import { type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import { Route, Switch, useLocation, Router as WouterRouter } from 'wouter';
import { StoreProvider } from '@/lib/store';
import { UIProvider } from '@/components/ui';
import { AppShell } from '@/components/shell';
import HomePage from '@/pages/home';
import DiscoverPage, { AestheticPage } from '@/pages/discover';
import ProductPage from '@/pages/product';
import ShelfPage from '@/pages/shelf';
import { MePage, UserPage } from '@/pages/profile';
import ProfileEditPage from '@/pages/profile-edit';
import BoardsPage, { BoardDetailPage, BoardFormPage } from '@/pages/boards';
import { LookDetailPage, LookFormPage } from '@/pages/looks';

const queryClient = new QueryClient();

function Router() {
  return (
    <AppShell>
      <RoutedErrorBoundary>
        <Switch>
          <Route path="/" component={HomePage} />
          <Route path="/discover" component={DiscoverPage} />
          <Route path="/aesthetic/:slug" component={AestheticPage} />
          <Route path="/product/:id" component={ProductPage} />
          <Route path="/shelf" component={ShelfPage} />
          <Route path="/profile" component={MePage} />
          <Route path="/profile/edit" component={ProfileEditPage} />
          <Route path="/u/:id" component={UserPage} />
          <Route path="/boards" component={BoardsPage} />
          <Route path="/boards/new" component={BoardFormPage} />
          <Route path="/board/:id/edit" component={BoardFormPage} />
          <Route path="/board/:id" component={BoardDetailPage} />
          <Route path="/looks/new" component={LookFormPage} />
          <Route path="/look/:id" component={LookDetailPage} />
          <Route component={NotFound} />
        </Switch>
      </RoutedErrorBoundary>
    </AppShell>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <StoreProvider>
            <UIProvider>
              <Router />
            </UIProvider>
          </StoreProvider>
        </WouterRouter>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
