import { lazy, Suspense } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, useLocation } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/contexts/AuthContext";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import IntakeBanner from "@/components/IntakeBanner";
import WhatsAppButton from "@/components/WhatsAppButton";
import LiveChat from "@/components/LiveChat";
import Index from "./pages/Index.tsx";
const About = lazy(() => import("./pages/About.tsx"));
const Courses = lazy(() => import("./pages/Courses.tsx"));
const Lessons = lazy(() => import("./pages/Lessons.tsx"));
const Books = lazy(() => import("./pages/Books.tsx"));
const Contact = lazy(() => import("./pages/Contact.tsx"));
const Register = lazy(() => import("./pages/Register.tsx"));
const Login = lazy(() => import("./pages/Login.tsx"));
const Dashboard = lazy(() => import("./pages/Dashboard.tsx"));
const PlacementTest = lazy(() => import("./pages/PlacementTest.tsx"));
const Assignments = lazy(() => import("./pages/Assignments.tsx"));
const Admin = lazy(() => import("./pages/Admin.tsx"));
const Teachers = lazy(() => import("./pages/Teachers.tsx"));
const Verify = lazy(() => import("./pages/Verify.tsx"));
const NotFound = lazy(() => import("./pages/NotFound.tsx"));
const ResetPassword = lazy(() => import("./pages/ResetPassword.tsx"));

// Shown while a page's code is downloading.
const PageLoading = () => (
  <div className="pt-16 min-h-screen flex items-center justify-center text-muted-foreground" role="status">
    Loading…
  </div>
);

const queryClient = new QueryClient();

// Floating help buttons; hidden on /admin, which has its own chat inbox.
const FloatingHelp = () => {
  const { pathname } = useLocation();
  if (pathname.startsWith("/admin")) return null;
  return (
    <>
      <LiveChat />
      <WhatsAppButton />
    </>
  );
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <Navbar />
          <IntakeBanner />
          <Suspense fallback={<PageLoading />}>
            <Routes>
              <Route path="/" element={<Index />} />
              <Route path="/about" element={<About />} />
              <Route path="/courses" element={<Courses />} />
              <Route path="/lessons" element={<Lessons />} />
              <Route path="/books" element={<Books />} />
              <Route path="/contact" element={<Contact />} />
              <Route path="/register" element={<Register />} />
              <Route path="/login" element={<Login />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/placement-test" element={<PlacementTest />} />
              <Route path="/assignments" element={<Assignments />} />
              <Route path="/admin" element={<Admin />} />
              <Route path="/teachers" element={<Teachers />} />
              <Route path="/verify" element={<Verify />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
          <Footer />
          <FloatingHelp />
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
