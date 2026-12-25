import { useState } from "react";
import { Navigate } from "react-router-dom";
import { ShieldAlert } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useIsAdmin } from "@/hooks/use-is-admin";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import RegistrationsPanel from "@/components/admin/RegistrationsPanel";
import StudentsPanel from "@/components/admin/StudentsPanel";
import CertificatesPanel from "@/components/admin/CertificatesPanel";

export default function AdminDashboard() {
  const { user, loading: authLoading } = useAuth();
  const isAdmin = useIsAdmin();
  const [certReload, setCertReload] = useState(0);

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
          <p className="text-primary-foreground/70">Registrations, student levels and certificates</p>
        </div>
      </section>

      <section className="pt-8 pb-32 md:pb-10">
        <div className="container mx-auto px-4">
          <Tabs defaultValue="registrations">
            <TabsList className="mb-6 w-full sm:w-auto grid grid-cols-3 sm:inline-flex">
              <TabsTrigger value="registrations">Registrations</TabsTrigger>
              <TabsTrigger value="students">Students</TabsTrigger>
              <TabsTrigger value="certificates">Certificates</TabsTrigger>
            </TabsList>
            <TabsContent value="registrations">
              <RegistrationsPanel />
            </TabsContent>
            <TabsContent value="students">
              <StudentsPanel onCertificateIssued={() => setCertReload((n) => n + 1)} />
            </TabsContent>
            <TabsContent value="certificates">
              <CertificatesPanel reloadKey={certReload} />
            </TabsContent>
          </Tabs>
        </div>
      </section>
    </div>
  );
}
