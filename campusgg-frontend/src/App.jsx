import './App.css'
import { createBrowserRouter, createRoutesFromElements, Navigate, Route, RouterProvider } from 'react-router-dom'
import CreationGuard from './components/CreationGuard.jsx'
import Layout from './components/Layout.jsx'
import NotificationProvider from './components/notifications/NotificationProvider.jsx'
import { AuthProvider } from './context/AuthContext.jsx'
import { JoinedLobbiesProvider } from './context/JoinedLobbiesContext.jsx'
import CreateLobby from './pages/CreateLobby.jsx'
import Drafts from './pages/Drafts.jsx'
import Forum from './pages/Forum.jsx'
import Home from './pages/Home.jsx'
import Lobby from './pages/Lobby.jsx'
import LobbyDetail from './pages/LobbyDetail.jsx'
import MyContent from './pages/MyContent.jsx'
import SignIn from './pages/SignIn.jsx'
import SignUp from './pages/SignUp.jsx'
import VerifyEmail from './pages/VerifyEmail.jsx'

const loadCreatePost = async () => ({ Component: (await import('./pages/CreatePost.jsx')).default })
const loadPostDetail = async () => ({ Component: (await import('./pages/PostDetail.jsx')).default })
const loadProfile = async () => ({ Component: (await import('./pages/Profile.jsx')).default })
const loadChat = async () => ({ Component: (await import('./pages/Chat.jsx')).default })
const loadAdminReports = async () => ({ Component: (await import('./pages/AdminReports.jsx')).default })

const router = createBrowserRouter(createRoutesFromElements(
  <Route element={<Layout />}>
    <Route path="/" element={<Home />} />
    <Route path="/lobby" element={<Lobby />} />
    <Route id="lobby-detail" path="/lobby/:lobbyId" element={<LobbyDetail />} />
    <Route path="/matchmaking" element={<Navigate to="/lobby" replace />} />
    <Route element={<CreationGuard />}>
      <Route path="/create-lobby" element={<CreateLobby />} />
      <Route path="/create-post" lazy={loadCreatePost} />
      <Route path="/forum/channel/:slug/create-post" lazy={loadCreatePost} />
    </Route>
    <Route path="/forum" element={<Forum />} />
    <Route path="/forum/popular" element={<Navigate to="/forum" replace />} />
    <Route path="/forum/explore" element={<Navigate to="/forum" replace />} />
    <Route path="/forum/channel/:slug" element={<Forum />} />
    <Route id="post-detail" path="/forum/:postId" lazy={loadPostDetail} />
    <Route path="/chat" lazy={loadChat} />
    <Route path="/profile" lazy={loadProfile} />
    <Route path="/admin/reports" lazy={loadAdminReports} />
    <Route path="/my-content" element={<MyContent />} />
    <Route path="/drafts" element={<Drafts />} />
    <Route path="/signin" element={<SignIn />} />
    <Route path="/signup" element={<SignUp />} />
    <Route path="/verify-email" element={<VerifyEmail />} />
  </Route>
))

function returnToSignIn() {
  const { pathname, search, hash } = router.state.location
  if (pathname !== '/signin') {
    void router.navigate('/signin', { replace: true, state: { from: { pathname, search, hash } } })
  }
}

function App() {
  return (
    <NotificationProvider>
      <AuthProvider onExpired={returnToSignIn}>
        <JoinedLobbiesProvider>
          <RouterProvider router={router} />
        </JoinedLobbiesProvider>
      </AuthProvider>
    </NotificationProvider>
  )
}

export default App
