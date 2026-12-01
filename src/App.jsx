import { useEffect, useSyncExternalStore } from 'react'
import { Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import {
  BagIcon,
  HomeIcon,
  PersonIcon,
  PhoneIcon,
  StoreIcon,
} from './components/Icons.jsx'
import MaintenanceScreen from './components/MaintenanceScreen.jsx'
import RequireAuth from './components/RequireAuth.jsx'
import RequireAdminAuth from './components/RequireAdminAuth.jsx'
import RequireVendorAuth from './components/RequireVendorAuth.jsx'
import RequireProviderAuth from './components/RequireProviderAuth.jsx'
import AdminApprovals from './admin/AdminApprovals.jsx'
import AdminBroadcasts from './admin/AdminBroadcasts.jsx'
import AdminContent from './admin/AdminContent.jsx'
import AdminDashboard from './admin/AdminDashboard.jsx'
import AdminFinance from './admin/AdminFinance.jsx'
import AdminIssues from './admin/AdminIssues.jsx'
import AdminLayout from './admin/AdminLayout.jsx'
import AdminLogin from './admin/AdminLogin.jsx'
import AdminLostFound from './admin/AdminLostFound.jsx'
import AdminMarketplace from './admin/AdminMarketplace.jsx'
import AdminOrders from './admin/AdminOrders.jsx'
import AdminPayouts from './admin/AdminPayouts.jsx'
import AdminProviders from './admin/AdminProviders.jsx'
import AdminReports from './admin/AdminReports.jsx'
import AdminReviews from './admin/AdminReviews.jsx'
import AdminSettings from './admin/AdminSettings.jsx'
import AdminSos from './admin/AdminSos.jsx'
import AdminUsers from './admin/AdminUsers.jsx'
import AdminVendors from './admin/AdminVendors.jsx'
import ProviderAdoptions from './provider/ProviderAdoptions.jsx'
import ProviderAnalytics from './provider/ProviderAnalytics.jsx'
import ProviderDashboard from './provider/ProviderDashboard.jsx'
import ProviderHelp from './provider/ProviderHelp.jsx'
import ProviderHours from './provider/ProviderHours.jsx'
import ProviderLayout from './provider/ProviderLayout.jsx'
import ProviderMedicalRequests from './provider/ProviderMedicalRequests.jsx'
import ProviderLogin from './provider/ProviderLogin.jsx'
import ProviderNotifications from './provider/ProviderNotifications.jsx'
import ProviderProfilePage from './provider/ProviderProfile.jsx'
import ProviderReviews from './provider/ProviderReviews.jsx'
import ProviderServices from './provider/ProviderServices.jsx'
import ProviderSettings from './provider/ProviderSettings.jsx'
import ProviderSignup from './provider/ProviderSignup.jsx'
import ProviderTeam from './provider/ProviderTeam.jsx'
import ProviderVerification from './provider/ProviderVerification.jsx'
import VendorDashboard from './vendor/VendorDashboard.jsx'
import VendorLayout from './vendor/VendorLayout.jsx'
import VendorLogin from './vendor/VendorLogin.jsx'
import VendorOrderDetail from './vendor/VendorOrderDetail.jsx'
import VendorAnalytics from './vendor/VendorAnalytics.jsx'
import VendorInventory from './vendor/VendorInventory.jsx'
import VendorMenu from './vendor/VendorMenu.jsx'
import VendorOrders from './vendor/VendorOrders.jsx'
import VendorChats from './vendor/VendorChats.jsx'
import VendorForgot from './vendor/VendorForgot.jsx'
import VendorHealth from './vendor/VendorHealth.jsx'
import VendorHelp from './vendor/VendorHelp.jsx'
import VendorListings from './vendor/VendorListings.jsx'
import VendorListingEdit from './vendor/VendorListingEdit.jsx'
import VendorParents from './vendor/VendorParents.jsx'
import VendorLitters from './vendor/VendorLitters.jsx'
import VendorPayouts from './vendor/VendorPayouts.jsx'
import VendorPharmacists from './vendor/VendorPharmacists.jsx'
import VendorPrescriptions from './vendor/VendorPrescriptions.jsx'
import VendorProductEdit from './vendor/VendorProductEdit.jsx'
import VendorPromoEdit from './vendor/VendorPromoEdit.jsx'
import VendorPromotions from './vendor/VendorPromotions.jsx'
import VendorReviews from './vendor/VendorReviews.jsx'
import VendorIssues from './vendor/VendorIssues.jsx'
import VendorRequests from './vendor/VendorRequests.jsx'
import VendorSettings from './vendor/VendorSettings.jsx'
import VendorSignup from './vendor/VendorSignup.jsx'
import VendorVerification from './vendor/VendorVerification.jsx'
import { useLocale } from './context/LocaleContext.jsx'
import {
  getAuthSession,
  getSplashNextPath,
  isLoggedIn,
  isOnboardingDone,
  subscribeAuth,
} from './data/auth.js'
import { useLiveBackend } from './lib/env.js'
import { getAuthState, subscribeAuthState } from './services/auth.service.js'
import {
  getAdminSettingsRevision,
  isMaintenanceMode,
  subscribeAdminSettings,
} from './data/adminSettings.js'
import { placeholders } from './data/profile.js'
import AuthName from './pages/AuthName.jsx'
import AuthOtp from './pages/AuthOtp.jsx'
import AuthPermissions from './pages/AuthPermissions.jsx'
import AuthPhone from './pages/AuthPhone.jsx'
import Cart from './pages/Cart.jsx'
import ChatConversation from './pages/ChatConversation.jsx'
import ChatInbox from './pages/ChatInbox.jsx'
import Checkout from './pages/Checkout.jsx'
import AboutPetze from './pages/AboutPetze.jsx'
import AddressForm from './pages/AddressForm.jsx'
import Addresses from './pages/Addresses.jsx'
import CreateListing from './pages/CreateListing.jsx'
import EditProfile from './pages/EditProfile.jsx'
import HelpCenter from './pages/HelpCenter.jsx'
import Home from './pages/Home.jsx'
import KennelProfile from './pages/KennelProfile.jsx'
import Language from './pages/Language.jsx'
import MyLostFound from './pages/MyLostFound.jsx'
import MyReviews from './pages/MyReviews.jsx'
import NotificationSettings from './pages/NotificationSettings.jsx'
import PartnerSignup from './pages/PartnerSignup.jsx'
import PaymentMethods from './pages/PaymentMethods.jsx'
import PetzeWallet from './pages/PetzeWallet.jsx'
import PlaceDetail from './pages/PlaceDetail.jsx'
import Places from './pages/Places.jsx'
import ReportProblem from './pages/ReportProblem.jsx'
import ReportStray from './pages/ReportStray.jsx'
import SafetyTips from './pages/SafetyTips.jsx'
import Saved from './pages/Saved.jsx'
import Settings from './pages/Settings.jsx'
import StrayConfirm from './pages/StrayConfirm.jsx'
import StrayPartners from './pages/StrayPartners.jsx'
import TermsPrivacy from './pages/TermsPrivacy.jsx'
import ListingDetail from './pages/ListingDetail.jsx'
import LostFound from './pages/LostFound.jsx'
import LostFoundDetail from './pages/LostFoundDetail.jsx'
import LostFoundMap from './pages/LostFoundMap.jsx'
import Market from './pages/Market.jsx'
import MarketSellers from './pages/MarketSellers.jsx'
import Search from './pages/Search.jsx'
import MyListings from './pages/MyListings.jsx'
import MyOrders from './pages/MyOrders.jsx'
import Notifications from './pages/Notifications.jsx'
import OrderDetails from './pages/OrderDetails.jsx'
import Orders from './pages/Orders.jsx'
import PetEdit from './pages/PetEdit.jsx'
import PetProfile from './pages/PetProfile.jsx'
import PostLostFound from './pages/PostLostFound.jsx'
import Profile from './pages/Profile.jsx'
import ProviderProfile from './pages/ProviderProfile.jsx'
import Screen from './pages/Screen.jsx'
import Services from './pages/Services.jsx'
import Sos from './pages/Sos.jsx'
import Splash from './pages/Splash.jsx'
import Store from './pages/Store.jsx'
import TrackOrder from './pages/TrackOrder.jsx'
import WelcomeLanguage from './pages/WelcomeLanguage.jsx'
import WelcomeOnboarding from './pages/WelcomeOnboarding.jsx'
import WriteReview from './pages/WriteReview.jsx'
import './data/orderBridge.js'
import './data/vendorMenu.js'

function Placeholder() {
  const { pathname } = useLocation()
  const { t } = useLocale()
  const meta = placeholders[pathname] || {
    title: t('common.comingSoon'),
    text: t('common.comingSoonText'),
  }
  return <Screen title={meta.title} text={meta.text} />
}

function Guard({ children }) {
  return <RequireAuth>{children}</RequireAuth>
}

function HomeEntry() {
  const live = useLiveBackend()
  const auth = useSyncExternalStore(subscribeAuthState, getAuthState, getAuthState)
  useSyncExternalStore(subscribeAuth, getAuthSession, getAuthSession)
  if (live && !(auth.ready && auth.profileReady)) {
    return (
      <div className="ob-page" style={{ display: 'grid', placeItems: 'center', minHeight: '40vh' }}>
        <p className="muted">Loading…</p>
      </div>
    )
  }
  const session = getAuthSession()
  if (session.loggedIn && isOnboardingDone()) return <Home />
  if (!session.languageChosen) return <Navigate to="/splash" replace />
  return <Navigate to={getSplashNextPath()} replace />
}

function App() {
  const { t } = useLocale()
  const { pathname, search } = useLocation()
  const loggedIn = useSyncExternalStore(subscribeAuth, isLoggedIn, isLoggedIn)
  const onboardingDone = useSyncExternalStore(subscribeAuth, isOnboardingDone, isOnboardingDone)
  const onboardingPet = pathname === '/pets/new' && search.includes('onboarding=1')
  const orderDetailPath =
    /^\/orders\/[^/]+$/.test(pathname) &&
    !['cart', 'checkout'].includes(pathname.split('/')[2])
  const isVendor = pathname.startsWith('/vendor')
  const isProvider = pathname.startsWith('/provider')
  const isAdmin = pathname.startsWith('/admin')
  useSyncExternalStore(subscribeAdminSettings, getAdminSettingsRevision, getAdminSettingsRevision)
  const maintenance = isMaintenanceMode() && !isVendor && !isProvider && !isAdmin
  const hideTabbar =
    pathname === '/splash' ||
    pathname.startsWith('/welcome') ||
    pathname.startsWith('/auth/') ||
    onboardingPet ||
    pathname.startsWith('/pets/') ||
    pathname.startsWith('/marketplace/') ||
    pathname.startsWith('/market/kennels') ||
    pathname === '/chat' ||
    pathname.startsWith('/chat/') ||
    pathname.startsWith('/services/') ||
    pathname.startsWith('/places') ||
    pathname.startsWith('/sos/') ||
    /^\/lost-found\/.+/.test(pathname) ||
    pathname === '/orders' ||
    pathname === '/my-listings' ||
    orderDetailPath ||
    pathname.startsWith('/orders/store/') ||
    pathname === '/orders/cart' ||
    pathname === '/orders/checkout' ||
    pathname.startsWith('/orders/track/') ||
    pathname.startsWith('/order/track/') ||
    pathname.startsWith('/orders/details/') ||
    /\/orders\/[^/]+\/report$/.test(pathname) ||
    pathname === '/notifications' ||
    pathname.startsWith('/notifications/') ||
    pathname === '/profile/edit' ||
    pathname.startsWith('/profile/addresses') ||
    pathname === '/profile/payments' ||
    pathname === '/profile/wallet' ||
    pathname === '/profile/saved' ||
    pathname === '/profile/reviews' ||
    pathname === '/profile/lost-found' ||
    pathname === '/profile/settings' ||
    pathname === '/profile/language' ||
    pathname === '/profile/help' ||
    pathname === '/profile/safety' ||
    pathname === '/profile/terms' ||
    pathname === '/profile/about' ||
    pathname === '/profile/partner' ||
    pathname === '/profile/business' ||
    isVendor ||
    isProvider ||
    isAdmin

  useEffect(() => {
    const root = document.getElementById('root')
    const desktopPanel = isVendor || isProvider || isAdmin
    document.body.classList.toggle('vendor-mode', desktopPanel)
    root?.classList.toggle('vendor-root', desktopPanel)
    return () => {
      document.body.classList.remove('vendor-mode')
      root?.classList.remove('vendor-root')
    }
  }, [isVendor, isProvider, isAdmin])

  if (maintenance) return <MaintenanceScreen />

  return (
    <>
      <Routes>
        <Route path="/splash" element={<Splash />} />
        <Route path="/welcome/language" element={<WelcomeLanguage />} />
        <Route path="/welcome" element={<WelcomeOnboarding />} />
        <Route path="/auth/phone" element={<AuthPhone />} />
        <Route path="/auth/otp" element={<AuthOtp />} />
        <Route path="/auth/name" element={<AuthName />} />
        <Route path="/auth/permissions" element={<AuthPermissions />} />
        <Route path="/home" element={<Navigate to="/" replace />} />

        <Route path="/" element={<HomeEntry />} />
        <Route
          path="/notifications"
          element={
            <Guard>
              <Notifications />
            </Guard>
          }
        />
        <Route
          path="/notifications/settings"
          element={
            <Guard>
              <NotificationSettings />
            </Guard>
          }
        />
        <Route
          path="/market"
          element={
            <Guard>
              <Market />
            </Guard>
          }
        />
        <Route
          path="/market/sellers"
          element={
            <Guard>
              <MarketSellers />
            </Guard>
          }
        />
        <Route
          path="/search"
          element={
            <Guard>
              <Search />
            </Guard>
          }
        />
        <Route
          path="/market/kennels/:kennelId"
          element={
            <Guard>
              <KennelProfile />
            </Guard>
          }
        />
        <Route
          path="/market/kennels/:kennelId/reviews"
          element={
            <Guard>
              <WriteReview />
            </Guard>
          }
        />
        <Route
          path="/marketplace/new"
          element={
            <Guard>
              <CreateListing />
            </Guard>
          }
        />
        <Route
          path="/marketplace/:id"
          element={
            <Guard>
              <ListingDetail />
            </Guard>
          }
        />
        <Route
          path="/marketplace/:id/edit"
          element={
            <Guard>
              <CreateListing />
            </Guard>
          }
        />
        <Route
          path="/marketplace/:id/report"
          element={
            <Guard>
              <ReportProblem />
            </Guard>
          }
        />
        <Route
          path="/chat"
          element={
            <Guard>
              <ChatInbox />
            </Guard>
          }
        />
        <Route
          path="/chat/:chatId"
          element={
            <Guard>
              <ChatConversation />
            </Guard>
          }
        />
        <Route
          path="/chat/:chatId/report"
          element={
            <Guard>
              <ReportProblem />
            </Guard>
          }
        />
        <Route
          path="/services"
          element={
            <Guard>
              <Services />
            </Guard>
          }
        />
        <Route
          path="/services/:providerId"
          element={
            <Guard>
              <ProviderProfile />
            </Guard>
          }
        />
        <Route
          path="/services/:providerId/reviews"
          element={
            <Guard>
              <WriteReview />
            </Guard>
          }
        />
        <Route
          path="/services/:providerId/report"
          element={
            <Guard>
              <ReportProblem />
            </Guard>
          }
        />
        <Route
          path="/places"
          element={
            <Guard>
              <Places />
            </Guard>
          }
        />
        <Route
          path="/places/:placeId"
          element={
            <Guard>
              <PlaceDetail />
            </Guard>
          }
        />
        <Route
          path="/places/:placeId/reviews"
          element={
            <Guard>
              <WriteReview />
            </Guard>
          }
        />
        <Route
          path="/lost-found"
          element={
            <Guard>
              <LostFound />
            </Guard>
          }
        />
        <Route
          path="/lost-found/new"
          element={
            <Guard>
              <PostLostFound />
            </Guard>
          }
        />
        <Route
          path="/lost-found/map"
          element={
            <Guard>
              <LostFoundMap />
            </Guard>
          }
        />
        <Route
          path="/lost-found/post/lost"
          element={<Navigate to="/lost-found/new?type=lost" replace />}
        />
        <Route
          path="/lost-found/post/found"
          element={<Navigate to="/lost-found/new?type=found" replace />}
        />
        <Route
          path="/lost-found/:postId"
          element={
            <Guard>
              <LostFoundDetail />
            </Guard>
          }
        />
        <Route
          path="/order-now"
          element={
            <Guard>
              <Orders />
            </Guard>
          }
        />
        <Route
          path="/orders/cart"
          element={
            <Guard>
              <Cart />
            </Guard>
          }
        />
        <Route
          path="/orders/checkout"
          element={
            <Guard>
              <Checkout />
            </Guard>
          }
        />
        <Route
          path="/orders/track/:orderId"
          element={
            <Guard>
              <TrackOrder />
            </Guard>
          }
        />
        <Route
          path="/order/track/:id"
          element={
            <Guard>
              <TrackOrder />
            </Guard>
          }
        />
        <Route
          path="/orders/details/:orderId"
          element={
            <Guard>
              <OrderDetails />
            </Guard>
          }
        />
        <Route
          path="/orders/store/:storeId"
          element={
            <Guard>
              <Store />
            </Guard>
          }
        />
        <Route
          path="/orders/store/:storeId/reviews"
          element={
            <Guard>
              <WriteReview />
            </Guard>
          }
        />
        <Route
          path="/orders/store/:storeId/report"
          element={
            <Guard>
              <ReportProblem />
            </Guard>
          }
        />
        <Route
          path="/orders"
          element={
            <Guard>
              <MyOrders />
            </Guard>
          }
        />
        <Route
          path="/orders/:orderId/report"
          element={
            <Guard>
              <ReportProblem />
            </Guard>
          }
        />
        <Route
          path="/orders/:orderId"
          element={
            <Guard>
              <OrderDetails />
            </Guard>
          }
        />
        <Route
          path="/my-listings"
          element={
            <Guard>
              <MyListings />
            </Guard>
          }
        />
        <Route path="/profile/orders" element={<Navigate to="/orders" replace />} />
        <Route path="/profile/listings" element={<Navigate to="/my-listings" replace />} />
        <Route
          path="/profile/edit"
          element={
            <Guard>
              <EditProfile />
            </Guard>
          }
        />
        <Route
          path="/profile/addresses"
          element={
            <Guard>
              <Addresses />
            </Guard>
          }
        />
        <Route
          path="/profile/addresses/new"
          element={
            <Guard>
              <AddressForm />
            </Guard>
          }
        />
        <Route
          path="/profile/addresses/:addressId/edit"
          element={
            <Guard>
              <AddressForm />
            </Guard>
          }
        />
        <Route
          path="/profile/payments"
          element={
            <Guard>
              <PaymentMethods />
            </Guard>
          }
        />
        <Route
          path="/profile/wallet"
          element={
            <Guard>
              <PetzeWallet />
            </Guard>
          }
        />
        <Route
          path="/profile/saved"
          element={
            <Guard>
              <Saved />
            </Guard>
          }
        />
        <Route
          path="/profile/reviews"
          element={
            <Guard>
              <MyReviews />
            </Guard>
          }
        />
        <Route
          path="/profile/lost-found"
          element={
            <Guard>
              <MyLostFound />
            </Guard>
          }
        />
        <Route
          path="/profile/settings"
          element={
            <Guard>
              <Settings />
            </Guard>
          }
        />
        <Route
          path="/profile/language"
          element={
            <Guard>
              <Language />
            </Guard>
          }
        />
        <Route
          path="/profile/help"
          element={
            <Guard>
              <HelpCenter />
            </Guard>
          }
        />
        <Route
          path="/profile/safety"
          element={
            <Guard>
              <SafetyTips />
            </Guard>
          }
        />
        <Route
          path="/profile/terms"
          element={
            <Guard>
              <TermsPrivacy />
            </Guard>
          }
        />
        <Route
          path="/profile/about"
          element={
            <Guard>
              <AboutPetze />
            </Guard>
          }
        />
        <Route
          path="/profile/partner"
          element={
            <Guard>
              <PartnerSignup />
            </Guard>
          }
        />
        <Route path="/profile/business" element={<Navigate to="/profile/partner" replace />} />
        <Route
          path="/profile"
          element={
            <Guard>
              <Profile />
            </Guard>
          }
        />
        <Route path="/pets/new" element={<PetEdit />} />
        <Route
          path="/pets/:id/edit"
          element={
            <Guard>
              <PetEdit />
            </Guard>
          }
        />
        <Route
          path="/pets/:id"
          element={
            <Guard>
              <PetProfile />
            </Guard>
          }
        />
        <Route
          path="/sos"
          element={
            <Guard>
              <Sos />
            </Guard>
          }
        />
        <Route
          path="/sos/stray"
          element={
            <Guard>
              <ReportStray />
            </Guard>
          }
        />
        <Route
          path="/sos/stray/partners"
          element={
            <Guard>
              <StrayPartners />
            </Guard>
          }
        />
        <Route
          path="/sos/stray/sent"
          element={
            <Guard>
              <StrayConfirm />
            </Guard>
          }
        />
        <Route
          path="/profile/*"
          element={
            <Guard>
              <Placeholder />
            </Guard>
          }
        />
        <Route path="/admin/login" element={<AdminLogin />} />
        <Route
          path="/admin"
          element={
            <RequireAdminAuth>
              <AdminLayout />
            </RequireAdminAuth>
          }
        >
          <Route index element={<AdminDashboard />} />
          <Route path="approvals" element={<AdminApprovals />} />
          <Route path="users" element={<AdminUsers />} />
          <Route path="vendors" element={<AdminVendors />} />
          <Route path="providers" element={<AdminProviders />} />
          <Route path="orders" element={<AdminOrders />} />
          <Route path="issues" element={<AdminIssues />} />
          <Route path="reports" element={<AdminReports />} />
          <Route path="marketplace" element={<AdminMarketplace />} />
          <Route path="lost-found" element={<AdminLostFound />} />
          <Route path="sos" element={<AdminSos />} />
          <Route path="finance" element={<AdminFinance />} />
          <Route path="payouts" element={<AdminPayouts />} />
          <Route path="reviews" element={<AdminReviews />} />
          <Route path="content" element={<AdminContent />} />
          <Route path="broadcasts" element={<AdminBroadcasts />} />
          <Route path="settings" element={<AdminSettings />} />
        </Route>
        <Route path="/vendor/login" element={<VendorLogin />} />
        <Route path="/vendor/forgot" element={<VendorForgot />} />
        <Route path="/vendor/signup" element={<VendorSignup />} />
        <Route path="/vendor/verification" element={<VendorVerification />} />
        <Route
          path="/vendor"
          element={
            <RequireVendorAuth>
              <VendorLayout />
            </RequireVendorAuth>
          }
        >
          <Route index element={<VendorDashboard />} />
          <Route path="orders" element={<VendorOrders />}>
            <Route path=":orderId" element={<VendorOrderDetail />} />
          </Route>
          <Route path="issues" element={<VendorIssues />} />
          <Route path="requests" element={<VendorRequests />} />
          <Route path="menu" element={<VendorMenu />} />
          <Route path="menu/new" element={<VendorProductEdit />} />
          <Route path="menu/:productId" element={<VendorProductEdit />} />
          <Route path="promotions" element={<VendorPromotions />} />
          <Route path="promotions/new" element={<VendorPromoEdit />} />
          <Route path="promotions/:promoId" element={<VendorPromoEdit />} />
          <Route path="inventory" element={<VendorInventory />} />
          <Route path="prescriptions" element={<VendorPrescriptions />} />
          <Route path="pharmacists" element={<VendorPharmacists />} />
          <Route path="listings" element={<VendorListings />} />
          <Route path="listings/new" element={<VendorListingEdit />} />
          <Route path="listings/:listingId" element={<VendorListingEdit />} />
          <Route path="parents" element={<VendorParents />} />
          <Route path="litters" element={<VendorLitters />} />
          <Route path="health" element={<VendorHealth />} />
          <Route path="chats" element={<VendorChats />} />
          <Route path="analytics" element={<VendorAnalytics />} />
          <Route path="payouts" element={<VendorPayouts />} />
          <Route path="reviews" element={<VendorReviews />} />
          <Route path="settings" element={<VendorSettings />} />
          <Route path="help" element={<VendorHelp />} />
        </Route>
        <Route path="/provider/login" element={<ProviderLogin />} />
        <Route path="/provider/signup" element={<ProviderSignup />} />
        <Route path="/provider/verification" element={<ProviderVerification />} />
        <Route
          path="/provider"
          element={
            <RequireProviderAuth>
              <ProviderLayout />
            </RequireProviderAuth>
          }
        >
          <Route index element={<ProviderDashboard />} />
          <Route path="profile" element={<ProviderProfilePage />} />
          <Route path="services" element={<ProviderServices />} />
          <Route path="team" element={<ProviderTeam />} />
          <Route path="hours" element={<ProviderHours />} />
          <Route path="medical-requests" element={<ProviderMedicalRequests />} />
          <Route path="reviews" element={<ProviderReviews />} />
          <Route path="analytics" element={<ProviderAnalytics />} />
          <Route path="adoptions" element={<ProviderAdoptions />} />
          <Route path="notifications" element={<ProviderNotifications />} />
          <Route path="settings" element={<ProviderSettings />} />
          <Route path="help" element={<ProviderHelp />} />
        </Route>
      </Routes>
      {hideTabbar || !loggedIn || !onboardingDone ? null : (
        <nav className="tabbar" aria-label={t('nav.primary')}>
          <span className="sos-glow" aria-hidden="true" />
          <div className="tabbar-bg" aria-hidden="true">
            <svg className="tabbar-shape" viewBox="0 0 370 106" preserveAspectRatio="none">
              <path d="M30 46H133.42A16 16 0 0 0 148.71 34.74A38 38 0 0 1 221.29 34.74A16 16 0 0 0 236.58 46H340A30 30 0 0 1 370 76A30 30 0 0 1 340 106H30A30 30 0 0 1 0 76A30 30 0 0 1 30 46Z" />
            </svg>
          </div>
          <NavLink to="/" end className="tab">
            {({ isActive }) => (
              <>
                <HomeIcon filled={isActive} />
                <span>{t('nav.home')}</span>
                {isActive ? <span className="tab-dot" /> : null}
              </>
            )}
          </NavLink>
          <NavLink to="/market" className="tab">
            {({ isActive }) => (
              <>
                <StoreIcon filled={isActive} />
                <span>{t('nav.market')}</span>
                {isActive ? <span className="tab-dot" /> : null}
              </>
            )}
          </NavLink>
          <NavLink to="/sos" className="tab tab-sos">
            <span className="sos-fab">
              <PhoneIcon />
              {t('nav.sos')}
            </span>
          </NavLink>
          <NavLink to="/order-now" className="tab">
            {({ isActive }) => (
              <>
                <BagIcon />
                <span>{t('nav.orders')}</span>
                {isActive ? <span className="tab-dot" /> : null}
              </>
            )}
          </NavLink>
          <NavLink to="/profile" className="tab">
            {({ isActive }) => (
              <>
                <PersonIcon filled={isActive} />
                <span>{t('nav.profile')}</span>
                {isActive ? <span className="tab-dot" /> : null}
              </>
            )}
          </NavLink>
        </nav>
      )}
    </>
  )
}

export default App
