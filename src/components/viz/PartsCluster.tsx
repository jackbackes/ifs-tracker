import { useEffect, useRef, useState } from 'react'
import {
  forceSimulation,
  forceManyBody,
  forceLink,
  forceCenter,
  forceCollide,
  type Simulation,
  type SimulationNodeDatum,
  type SimulationLinkDatum,
} from 'd3-force'
import type { Part, Relationship, CheckIn } from '@/domain/types'
import { PART_ROLES } from '@/domain/types'

interface Node extends SimulationNodeDatum {
  id: string
  name: string
  color: string
  role: string
  radius: number
  isSelf?: boolean
}

type LinkPhase = 'entering' | 'present' | 'leaving'

interface ManagedLink extends SimulationLinkDatum<Node> {
  key: string
  type: string
  phase: LinkPhase
  phaseStartedAt: number
}

const ROLE_COLOR = Object.fromEntries(PART_ROLES.map((r) => [r.id, r.color]))
const SELF_ID = '__self__'
// Entering is a deliberate "drawing in" — line grows from source to target with
// a width pulse, so it's visible without relying on alpha alone. Leaving is a
// faster fade-out.
const EDGE_ENTER_MS = 650
const EDGE_LEAVE_MS = 450
const EDGE_WIDTH_PULSE = 3.0 // line starts at WIDTH_PULSE × base, settles to 1×

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3)
}

// Inverse of easeOutCubic — given an output value, what input produced it?
// Used to keep transitions continuous when a link flips direction mid-animation.
function inverseEaseOutCubic(y: number): number {
  return 1 - Math.pow(1 - Math.max(0, Math.min(1, y)), 1 / 3)
}

function linkKey(source: string, target: string, type: string): string {
  return `${source}|${target}|${type}`
}

interface LinkAnim {
  alpha: number
  // What fraction of the segment to draw. Entering links grow from source to
  // target (lengthFrac 0 → 1); present and leaving stay at 1.
  lengthFrac: number
  // Multiplier on the type's base line width. > 1 during entry pulse.
  widthMult: number
}

function computeLinkAnim(link: ManagedLink, now: number): LinkAnim {
  if (link.phase === 'present') return { alpha: 1, lengthFrac: 1, widthMult: 1 }
  const dt = Math.max(0, now - link.phaseStartedAt)
  if (link.phase === 'entering') {
    const t = Math.min(1, dt / EDGE_ENTER_MS)
    const eased = easeOutCubic(t)
    // Width starts at WIDTH_PULSE×, settles to 1× on the same curve.
    const widthMult = 1 + (EDGE_WIDTH_PULSE - 1) * (1 - eased)
    return { alpha: 1, lengthFrac: eased, widthMult }
  }
  // leaving
  const t = Math.min(1, dt / EDGE_LEAVE_MS)
  return { alpha: 1 - easeOutCubic(t), lengthFrac: 1, widthMult: 1 }
}

function durationForPhase(phase: LinkPhase): number {
  return phase === 'entering' ? EDGE_ENTER_MS : EDGE_LEAVE_MS
}

export default function PartsCluster({
  parts,
  relationships,
  checkins,
  width = 720,
  height = 520,
  onSelect,
}: {
  parts: Part[]
  relationships: Relationship[]
  checkins: CheckIn[]
  width?: number
  height?: number
  onSelect?: (id: string) => void
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const simRef = useRef<Simulation<Node, ManagedLink> | null>(null)
  const hoverIdRef = useRef<string | null>(null)
  // Persistent node objects keyed by id. We mutate these across data changes so
  // that nodes whose id survives keep their x/y/vx/vy — the simulation then
  // nudges them toward the new equilibrium instead of teleporting.
  const nodesByIdRef = useRef<Map<string, Node>>(new Map())
  const nodesRef = useRef<Node[]>([])
  // All links the canvas knows about, including 'leaving' ones that are
  // fading out but no longer apply force.
  const linksByKeyRef = useRef<Map<string, ManagedLink>>(new Map())
  // The subset of links currently driving force — entering + present, not
  // leaving (so removed edges don't keep pulling their endpoints together).
  const liveLinksRef = useRef<ManagedLink[]>([])
  const rafIdRef = useRef<number | null>(null)
  const renderRef = useRef<() => void>(() => {})
  const [, forceRender] = useState(0)

  // Resize canvas (HiDPI-aware) when dimensions change.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const dpr = window.devicePixelRatio || 1
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    canvas.style.width = width + 'px'
    canvas.style.height = height + 'px'
    const ctx = canvas.getContext('2d')
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    forceRender((n) => n + 1)
  }, [width, height])

  // Build / update the graph and simulation when data changes. We don't tear
  // the world down — we mutate the persistent node + link maps so survivors
  // keep their coordinates / phases and the sim runs in low-energy nudge mode.
  useEffect(() => {
    const prevNodeMap = nodesByIdRef.current
    const prevLinkMap = linksByKeyRef.current
    const cx = width / 2
    const cy = height / 2
    const now = performance.now()

    // ----- Nodes ---------------------------------------------------------
    const counts = new Map<string, number>()
    let maxCount = 0
    for (const c of checkins) {
      for (const a of c.activations) {
        const v = (counts.get(a.partId) ?? 0) + 1
        counts.set(a.partId, v)
        if (v > maxCount) maxCount = v
      }
    }

    let selfNode = prevNodeMap.get(SELF_ID)
    if (!selfNode) {
      selfNode = {
        id: SELF_ID,
        name: 'Self',
        color: '#f59e0b',
        role: 'self',
        radius: 22,
        isSelf: true,
        x: cx,
        y: cy,
        fx: cx,
        fy: cy,
      }
      prevNodeMap.set(SELF_ID, selfNode)
    } else {
      selfNode.fx = cx
      selfNode.fy = cy
    }

    const desiredNodeIds = new Set<string>([SELF_ID])
    const newNodes: Node[] = [selfNode]
    let addedNodes = 0

    for (const p of parts) {
      desiredNodeIds.add(p.id)
      const cnt = counts.get(p.id) ?? 0
      const radius = 12 + (maxCount > 0 ? (cnt / maxCount) * 20 : 0)
      const color = p.color || ROLE_COLOR[p.role] || '#999'
      const existing = prevNodeMap.get(p.id)
      if (existing) {
        existing.name = p.name
        existing.color = color
        existing.role = p.role
        existing.radius = radius
        newNodes.push(existing)
      } else {
        const jitter = 30
        const node: Node = {
          id: p.id,
          name: p.name,
          color,
          role: p.role,
          radius,
          x: cx + (Math.random() - 0.5) * jitter,
          y: cy + (Math.random() - 0.5) * jitter,
          vx: 0,
          vy: 0,
        }
        prevNodeMap.set(p.id, node)
        newNodes.push(node)
        addedNodes++
      }
    }

    let removedNodes = 0
    for (const id of Array.from(prevNodeMap.keys())) {
      if (!desiredNodeIds.has(id)) {
        prevNodeMap.delete(id)
        removedNodes++
      }
    }

    // ----- Links: lifecycle bookkeeping ---------------------------------
    const partIds = new Set(parts.map((p) => p.id))
    const desiredLinkKeys = new Set<string>()
    const desiredLinkSpecs: Array<{ key: string; source: string; target: string; type: string }> = []

    for (const r of relationships) {
      if (!partIds.has(r.fromPartId) || !partIds.has(r.toPartId)) continue
      const key = linkKey(r.fromPartId, r.toPartId, r.type)
      desiredLinkKeys.add(key)
      desiredLinkSpecs.push({ key, source: r.fromPartId, target: r.toPartId, type: r.type })
    }
    for (const p of parts) {
      const key = linkKey(SELF_ID, p.id, SELF_ID)
      desiredLinkKeys.add(key)
      desiredLinkSpecs.push({ key, source: SELF_ID, target: p.id, type: SELF_ID })
    }

    // Mark links no longer in desired set as 'leaving' (if not already).
    for (const [key, link] of prevLinkMap) {
      if (!desiredLinkKeys.has(key) && link.phase !== 'leaving') {
        // If it was mid-entering, preserve continuity: convert remaining
        // entering progress into leaving time so the visual doesn't jump.
        const cur = computeLinkAnim(link, now)
        const tForLeaving = inverseEaseOutCubic(1 - cur.alpha)
        link.phase = 'leaving'
        link.phaseStartedAt = now - tForLeaving * EDGE_LEAVE_MS
      }
    }

    // Insert or refresh desired links.
    for (const spec of desiredLinkSpecs) {
      const existing = prevLinkMap.get(spec.key)
      if (!existing) {
        prevLinkMap.set(spec.key, {
          key: spec.key,
          source: spec.source,
          target: spec.target,
          type: spec.type,
          phase: 'entering',
          phaseStartedAt: now,
        })
      } else if (existing.phase === 'leaving') {
        // Was fading out, now coming back — flip to entering with continuity.
        const cur = computeLinkAnim(existing, now)
        const tForEntering = inverseEaseOutCubic(cur.alpha)
        existing.phase = 'entering'
        existing.phaseStartedAt = now - tForEntering * EDGE_ENTER_MS
      }
      // If 'entering' or 'present', leave it alone.
    }

    // Promote entering links that have finished animating to 'present'.
    for (const link of prevLinkMap.values()) {
      if (link.phase === 'entering' && now - link.phaseStartedAt >= EDGE_ENTER_MS) {
        link.phase = 'present'
      }
    }

    // Force simulation only sees entering + present links.
    const liveLinks: ManagedLink[] = []
    for (const link of prevLinkMap.values()) {
      if (link.phase !== 'leaving') liveLinks.push(link)
    }

    simRef.current?.stop()
    nodesRef.current = newNodes
    liveLinksRef.current = liveLinks

    // Energy budget — scale alpha by churn (nodes only; link churn alone
    // mostly affects equilibrium without much rearrangement).
    const partyNodeCount = Math.max(1, newNodes.length - 1)
    const churn = (addedNodes + removedNodes) / partyNodeCount
    const wasEmpty = nodesRef.current.length <= 1 && prevNodeMap.size <= 1
    const targetAlpha = wasEmpty
      ? 1
      : addedNodes + removedNodes === 0
        ? 0.12
        : Math.min(0.6, 0.2 + churn * 0.5)

    const sim = forceSimulation<Node>(newNodes)
      .force(
        'link',
        forceLink<Node, ManagedLink>(liveLinks)
          .id((d) => d.id)
          .distance((l) => (l.type === SELF_ID ? 130 : 80))
          .strength((l) => (l.type === SELF_ID ? 0.05 : 0.4)),
      )
      .force('charge', forceManyBody().strength(-180))
      .force('center', forceCenter(cx, cy))
      .force('collide', forceCollide<Node>((d) => d.radius + 4))
      .alpha(targetAlpha)
      .alphaDecay(0.02)
      .velocityDecay(0.3)
    // d3 manages its own tick timer; we drive rendering separately so fades
    // can keep animating after the sim settles.
    sim.on('tick', null)
    simRef.current = sim

    const render = () => {
      const canvas = canvasRef.current
      const ctx = canvas?.getContext('2d')
      if (!ctx) return
      ctx.clearRect(0, 0, width, height)

      const tNow = performance.now()
      const hoverId = hoverIdRef.current

      // Edges — including leaving ones, each drawn with its computed animation.
      // Promote entering links whose animation is done to 'present', and
      // forget leaving links that have finished fading out.
      const toForget: string[] = []
      for (const link of linksByKeyRef.current.values()) {
        const phaseDur = durationForPhase(link.phase)
        if (link.phase === 'entering' && tNow - link.phaseStartedAt >= phaseDur) {
          link.phase = 'present'
        }
        if (link.phase === 'leaving' && tNow - link.phaseStartedAt >= phaseDur) {
          toForget.push(link.key)
          continue
        }
        const s = link.source as Node
        const t = link.target as Node
        if (typeof s !== 'object' || typeof t !== 'object') continue
        if (s.x == null || t.x == null) continue
        const anim = computeLinkAnim(link, tNow)
        if (anim.alpha <= 0 || anim.lengthFrac <= 0) continue

        // Style by relationship type.
        let baseWidth: number
        if (link.type === SELF_ID) {
          ctx.strokeStyle = 'rgba(245, 158, 11, 0.5)'
          baseWidth = 1
          ctx.setLineDash([])
        } else if (link.type === 'polarized') {
          ctx.strokeStyle = 'rgba(239, 68, 68, 0.55)'
          baseWidth = 1.5
          ctx.setLineDash([4, 3])
        } else if (link.type === 'protects') {
          ctx.strokeStyle = 'rgba(99, 102, 241, 0.55)'
          baseWidth = 1.5
          ctx.setLineDash([])
        } else {
          ctx.strokeStyle = 'rgba(120,113,108,0.4)'
          baseWidth = 1
          ctx.setLineDash([])
        }
        // Self anchors are normally very faint (alpha 0.15). The above gives
        // them more visibility during animations; we'll dampen them back to
        // their resting state via globalAlpha when phase === 'present'.
        const restingDamper = link.type === SELF_ID && link.phase === 'present' ? 0.3 : 1

        ctx.globalAlpha = anim.alpha * restingDamper
        ctx.lineWidth = baseWidth * anim.widthMult
        // Line caps look nicer when the segment is short during entry growth.
        ctx.lineCap = 'round'
        const endX = s.x + (t.x! - s.x) * anim.lengthFrac
        const endY = s.y! + (t.y! - s.y!) * anim.lengthFrac
        ctx.beginPath()
        ctx.moveTo(s.x, s.y!)
        ctx.lineTo(endX, endY)
        ctx.stroke()
      }
      ctx.setLineDash([])
      ctx.lineCap = 'butt'
      ctx.globalAlpha = 1
      for (const k of toForget) linksByKeyRef.current.delete(k)

      // Nodes
      for (const n of nodesRef.current) {
        if (n.x == null || n.y == null) continue
        ctx.beginPath()
        ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2)
        ctx.fillStyle = n.color
        ctx.globalAlpha = n.isSelf ? 1 : 0.9
        ctx.fill()
        ctx.globalAlpha = 1
        if (n.id === hoverId) {
          ctx.strokeStyle = '#111'
          ctx.lineWidth = 2
        } else {
          ctx.strokeStyle = 'rgba(0,0,0,0.15)'
          ctx.lineWidth = 1
        }
        ctx.stroke()

        ctx.font = `${n.isSelf ? '600 13px' : '500 11px'} Inter, sans-serif`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        if (n.isSelf) {
          ctx.fillStyle = '#fff'
          ctx.fillText('Self', n.x, n.y)
        } else {
          ctx.fillStyle = '#1c1917'
          ctx.fillText(n.name, n.x, n.y + n.radius + 12)
        }
      }
    }

    renderRef.current = render

    const hasActiveFades = (): boolean => {
      const tNow = performance.now()
      for (const link of linksByKeyRef.current.values()) {
        if (link.phase === 'present') continue
        if (tNow - link.phaseStartedAt < durationForPhase(link.phase)) return true
      }
      return false
    }

    const loop = () => {
      render()
      const s = simRef.current
      const simActive = s != null && s.alpha() > s.alphaMin()
      if (simActive || hasActiveFades()) {
        rafIdRef.current = requestAnimationFrame(loop)
      } else {
        rafIdRef.current = null
      }
    }

    if (rafIdRef.current === null) {
      rafIdRef.current = requestAnimationFrame(loop)
    }
    // First paint is immediate (don't wait a frame).
    render()

    return () => {
      sim.stop()
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current)
        rafIdRef.current = null
      }
    }
  }, [parts, relationships, checkins, width, height])

  const pickNode = (x: number, y: number): string | null => {
    for (const n of nodesRef.current) {
      if (n.x == null || n.y == null) continue
      const dx = n.x - x
      const dy = n.y - y
      if (Math.sqrt(dx * dx + dy * dy) <= n.radius) return n.id
    }
    return null
  }

  const handleMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const found = pickNode(e.clientX - rect.left, e.clientY - rect.top)
    if (found !== hoverIdRef.current) {
      hoverIdRef.current = found
      canvas.style.cursor = found && found !== SELF_ID ? 'pointer' : 'default'
      renderRef.current()
    }
  }

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const id = pickNode(e.clientX - rect.left, e.clientY - rect.top)
    if (id && id !== SELF_ID && onSelect) onSelect(id)
  }

  return (
    <div className="relative">
      <canvas
        ref={canvasRef}
        onMouseMove={handleMove}
        onMouseLeave={() => {
          hoverIdRef.current = null
          const canvas = canvasRef.current
          if (canvas) canvas.style.cursor = 'default'
          renderRef.current()
        }}
        onClick={handleClick}
        style={{ display: 'block', touchAction: 'manipulation' }}
      />
      <div className="absolute top-2 right-2 text-[10px] backdrop-blur-fallback px-2 py-1 rounded text-stone-500 space-y-0.5 pointer-events-none">
        <div>● size = activation frequency</div>
        <div><span className="text-amber-500">—</span> link to Self</div>
        <div><span className="text-indigo-500">—</span> protects · <span className="text-red-500">- -</span> polarized</div>
      </div>
    </div>
  )
}
