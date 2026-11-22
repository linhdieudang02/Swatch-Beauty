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
import ProductAddPage from '@/pages/product-add';
import ProductReportsPage from '@/pages/product-reports';
import ReviewReportsPage from '@/pages/review-reports';
import MemberReportsPage, { MySubmittedMemberReportsPage } from '@/pages/member-reports';
import PurchaseLinkReviewsPage from '@/pages/purchase-link-reviews';
import ShelfPage from '@/pages/shelf';
import { MePage, UserPage } from '@/pages/profile';
import ProfileEditPage from '@/pages/profile-edit';
import AdminPage from '@/pages/admin';
import BoardsPage, { BoardDetailPage, BoardFormPage } from '@/pages/boards';
import { LookDetailPage, LookFormPage } from '@/pages/looks';
import { AuthProvider, AuthReady, AuthPage, RequireAccount } from '@/lib/auth';
import { LanguageProvider } from '@/lib/i18n';
import { useUser } from '@clerk/react';
import { Redirect } from 'wouter';

const queryClient = new QueryClient();

function HomeRedirect() {
  const { isSignedIn } = useUser();
  return isSignedIn ? <Redirect to="/feed" /> : <HomePage />;
}

function PrivatePage({ component: Component }: { component: () => ReactNode }) {
  return <RequireAccount><Component /></RequireAccount>;
}

function Router() {
  return (
    <Switch>
      <Route path="/sign-in/*?"><AuthPage /></Route>
      <Route path="/sign-up/*?"><AuthPage signup /></Route>
      <Route>
    <AppShell>
      <RoutedErrorBoundary>
        <Switch>
          <Route path="/" component={HomeRedirect} />
          <Route path="/feed"><PrivatePage component={HomePage} /></Route>
          <Route path="/discover" component={DiscoverPage} />
          <Route path="/aesthetic/:slug" component={AestheticPage} />
          <Route path="/products/add"><PrivatePage component={ProductAddPage} /></Route>
          <Route path="/product/:id" component={ProductPage} />
          <Route path="/admin"><PrivatePage component={AdminPage} /></Route>
          <Route path="/product-reports"><PrivatePage component={ProductReportsPage} /></Route>
          <Route path="/review-reports"><PrivatePage component={ReviewReportsPage} /></Route>
          <Route path="/member-reports"><PrivatePage component={MemberReportsPage} /></Route>
          <Route path="/my-member-reports"><PrivatePage component={MySubmittedMemberReportsPage} /></Route>
          <Route path="/purchase-link-reviews"><PrivatePage component={PurchaseLinkReviewsPage} /></Route>
          <Route path="/shelf"><PrivatePage component={ShelfPage} /></Route>
          <Route path="/profile"><PrivatePage component={MePage} /></Route>
          <Route path="/profile/edit"><PrivatePage component={ProfileEditPage} /></Route>
          <Route path="/u/:id" component={UserPage} />
          <Route path="/boards" component={BoardsPage} />
          <Route path="/boards/new"><PrivatePage component={BoardFormPage} /></Route>
          <Route path="/board/:id/edit"><PrivatePage component={BoardFormPage} /></Route>
          <Route path="/board/:id" component={BoardDetailPage} />
          <Route path="/looks/new"><PrivatePage component={LookFormPage} /></Route>
          <Route path="/look/:id/edit"><PrivatePage component={LookFormPage} /></Route>
          <Route path="/look/:id" component={LookDetailPage} />
          <Route component={NotFound} />
        </Switch>
      </RoutedErrorBoundary>
    </AppShell>
      </Route>
    </Switch>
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
          <LanguageProvider>
          <AuthProvider>
          <AuthReady>
          <AccountContent />
          </AuthReady>
          </AuthProvider>
          </LanguageProvider>
        </WouterRouter>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

function AccountContent() {
  const { user } = useUser();
  return (
    <StoreProvider key={user?.id ?? 'guest'}>
            <UIProvider>
              <Router />
            </UIProvider>
    </StoreProvider>
  );
}

export default App;
