import { Route, Routes } from 'react-router'
import { AppShell } from './components/AppShell'
import { NotFoundPage } from './components/NotFoundPage'
import { UserMenu } from './features/auth/UserMenu'
import { CopilotButton } from './features/copilot/CopilotButton'
import { CopilotPanel } from './features/copilot/CopilotPanel'
import { CopilotProvider } from './features/copilot/CopilotProvider'
import { ContactPage } from './features/contacts/ContactPage'
import { ContactsPage } from './features/contacts/ContactsPage'
import { DashboardPage } from './features/dashboard/DashboardPage'
import { DealPage } from './features/deals/DealPage'
import { DealsPage } from './features/deals/DealsPage'
import { OrganizationPage } from './features/organizations/OrganizationPage'
import { OrganizationsPage } from './features/organizations/OrganizationsPage'
import { PipelinePage } from './features/pipeline/PipelinePage'
import { SearchBox } from './features/search/SearchBox'

export function App() {
  return (
    <CopilotProvider>
      <Routes>
        <Route
          element={
            <AppShell
              search={<SearchBox />}
              assistant={<CopilotButton />}
              account={<UserMenu />}
              aside={<CopilotPanel />}
            />
          }
        >
          <Route index element={<DashboardPage />} />
          <Route path="organizations" element={<OrganizationsPage />} />
          <Route path="organizations/:id" element={<OrganizationPage />} />
          <Route path="contacts" element={<ContactsPage />} />
          <Route path="contacts/:id" element={<ContactPage />} />
          <Route path="deals" element={<DealsPage />} />
          <Route path="deals/:id" element={<DealPage />} />
          <Route path="pipeline" element={<PipelinePage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </CopilotProvider>
  )
}
