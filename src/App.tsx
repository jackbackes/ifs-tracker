import { Routes, Route, Navigate } from 'react-router-dom'
import Layout from '@/components/Layout'
import Dashboard from '@/pages/Dashboard'
import PartsPage from '@/pages/PartsPage'
import PartDetailPage from '@/pages/PartDetailPage'
import CheckInPage from '@/pages/CheckInPage'
import CheckInDetailPage from '@/pages/CheckInDetailPage'
import InsightsPage from '@/pages/InsightsPage'
import StreamsPage from '@/pages/StreamsPage'
import SettingsPage from '@/pages/SettingsPage'

export default function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/parts" element={<PartsPage />} />
        <Route path="/parts/:id" element={<PartDetailPage />} />
        <Route path="/checkin" element={<CheckInPage />} />
        <Route path="/checkins/:id" element={<CheckInDetailPage />} />
        <Route path="/insights" element={<InsightsPage />} />
        <Route path="/streams" element={<StreamsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  )
}
