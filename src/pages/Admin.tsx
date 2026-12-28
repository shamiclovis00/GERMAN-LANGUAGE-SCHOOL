import { useState } from "react";
import { Navigate } from "react-router-dom";
import { ShieldAlert } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useIsAdmin } from "@/hooks/use-is-admin";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import RegistrationsPanel from "@/components/admin/RegistrationsPanel";
import StudentsPanel from "@/components/admin/StudentsPanel";
import CertificatesPanel from "@/components/admin/CertificatesPanel";
import ChatPanel from "@/components/admin/ChatPanel";
import OverviewPanel from "@/components/admin/OverviewPanel";
import LearningPanel from "@/components/admin/LearningPanel";
import LessonsPanel from "@/components/admin/LessonsPanel";
import ReportsPanel from "@/components/admin/ReportsPanel";
import ClassesPanel from "@/components/admin/ClassesPanel";
import AttendancePanel from "@/components/admin/AttendancePanel";
import IntakesPanel from "@/components/admin/IntakesPanel";

export default function AdminDashboard() {
  const { user, loading: authLoading } = useAuth();
  const isAdmin = useIsAdmin();
  const [unread, setUnread] = useState(0);
  const [certReload, setCertReload] = useState(0);
  const [tab, setTab] = useState("overview");
  const [overviewKey, setOverviewKey] = useState(0);
  const refreshOverview = () => setOverviewKey((n) => n + 1);

  if (authLoading || (user && isAdmin === null)) {
    return <div className="pt-16 min-h-screen flex items-center justify-center text-muted-foreground">Checking access…</div>;
  }
  if (!user) return <Navigate to="/login" replace />;
  if (!isAdmin) {
    return (
      <div className="pt-16 min-h-screen flex items-center justify-center px-4">
        <div className="text-center max-w-md">
          <ShieldAlert className="w-12 h-12 text-accent mx-auto mb-4" />
          <h1 className="font-display text-2xl font-bold text-foreground mb-2">Admins only</h1>
          <p className="text-muted-foreground">
            Your account ({user.email}) does not have admin access. Ask the school administrator to grant it.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="pt-16 min-h-screen bg-background">
      <section className="bg-hero-gradient py-12">
        <div className="container mx-auto px-4">
          <h1 className="font-display text-3xl md:text-4xl font-bold text-primary-foreground mb-1">Admin Dashboard</h1>
          <p className="text-primary-foreground/70">Admissions, students, teaching, certificates and messages, in one place</p>
        </div>
      </section>

      <section className="pt-8 pb-32 md:pb-10">
        <div className="container mx-auto px-4">
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList className="mb-6 w-full sm:w-auto h-auto grid grid-cols-3 sm:grid-cols-5 lg:inline-flex">
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="admissions">Admissions</TabsTrigger>
              <TabsTrigger value="intakes">Intakes</TabsTrigger>
              <TabsTrigger value="students">Students</TabsTrigger>
              <TabsTrigger value="classes">Classes</TabsTrigger>
              <TabsTrigger value="attendance">Attendance</TabsTrigger>
              <TabsTrigger value="learning">Learning</TabsTrigger>
              <TabsTrigger value="certificates">Certificates</TabsTrigger>
              <TabsTrigger value="messages">
                Messages
                {unread > 0 && <span className="ml-1.5 text-[11px] bg-accent text-accent-foreground rounded-full px-1.5" aria-label={`${unread} unread`}>{unread}</span>}
              </TabsTrigger>
              <TabsTrigger value="reports">Reports</TabsTrigger>
            </TabsList>
            <TabsContent value="overview">
              <OverviewPanel key={overviewKey} unread={unread} onOpen={setTab} />
            </TabsContent>
            <TabsContent value="admissions">
              <RegistrationsPanel />
            </TabsContent>
            <TabsContent value="intakes">
              <IntakesPanel onChanged={refreshOverview} />
            </TabsContent>
            <TabsContent value="students">
              <StudentsPanel onCertificateIssued={() => setCertReload((n) => n + 1)} />
            </TabsContent>
            <TabsContent value="classes">
              <ClassesPanel onChanged={refreshOverview} />
            </TabsContent>
            <TabsContent value="attendance">
              <AttendancePanel onChanged={refreshOverview} />
            </TabsContent>
            <TabsContent value="learning">
              <div className="space-y-10">
                <LessonsPanel />
                <LearningPanel />
              </div>
            </TabsContent>
            <TabsContent value="certificates">
              <CertificatesPanel reloadKey={certReload} />
            </TabsContent>
            <TabsContent value="reports">
              <ReportsPanel />
            </TabsContent>
            {/* Kept mounted so the unread count on the tab stays live. */}
            <TabsContent value="messages" forceMount className="data-[state=inactive]:hidden">
              <ChatPanel onUnreadChange={setUnread} />
            </TabsContent>
          </Tabs>
        </div>
      </section>
    </div>
  );
}
