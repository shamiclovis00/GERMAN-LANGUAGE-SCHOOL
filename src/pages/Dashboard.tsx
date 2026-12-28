import { useAuth } from "@/contexts/AuthContext";
import { Navigate, Link } from "react-router-dom";
import { motion } from "framer-motion";
import { BookOpen, Trophy, Clock, LogOut, ArrowRight, ClipboardList, Award } from "lucide-react";
import { CertificateEligibility, IssuedCertificates } from "@/components/Certificate";
import type { Tables } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { placementLevel } from "@/lib/assessments";
import MyClasses from "@/components/MyClasses";

const regStyle: Record<string, string> = {
  pending: "bg-amber-100 text-amber-800",
  approved: "bg-green-100 text-green-800",
  rejected: "bg-red-100 text-red-800",
};

const Dashboard = () => {
  const { user, loading, signOut } = useAuth();
  const [quizResults, setQuizResults] = useState<Tables<"quiz_results">[]>([]);
  const [profile, setProfile] = useState<Tables<"profiles"> | null>(null);
  const [certificates, setCertificates] = useState<Tables<"certificates">[]>([]);
  const [registrations, setRegistrations] = useState<Tables<"registrations">[]>([]);

  useEffect(() => {
    if (user) {
      supabase.from("profiles").select("*").eq("id", user.id).single().then(({ data }) => setProfile(data));
      supabase.from("quiz_results").select("*").eq("user_id", user.id).order("completed_at", { ascending: false }).then(({ data }) => setQuizResults(data || []));
      // RLS returns only certificates officially issued to this student.
      supabase.from("certificates").select("*").eq("user_id", user.id).eq("status", "issued").order("issued_at", { ascending: false }).then(({ data }) => setCertificates(data || []));
      supabase.from("registrations").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).then(({ data }) => setRegistrations(data || []));
    }
  }, [user]);

  if (loading) return <div className="pt-16 min-h-screen flex items-center justify-center">Loading...</div>;
  if (!user) return <Navigate to="/login" />;

  // Only results graded by the server count towards progress; older
  // browser-scored results are shown but marked as not verified.
  const verified = quizResults.filter((r) => r.graded_on_server && r.total > 0);
  const totalQuizzes = verified.length;
  const avgScore = totalQuizzes > 0 ? Math.round(verified.reduce((sum, r) => sum + (r.score / r.total) * 100, 0) / totalQuizzes) : 0;
  const placement = verified.find((r) => r.assessment_id === "placement");

  return (
    <div className="pt-16 min-h-screen bg-background">
      <section className="bg-hero-gradient py-16">
        <div className="container mx-auto px-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <motion.h1 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="font-display text-3xl md:text-4xl font-bold text-primary-foreground mb-2">
              Welcome, {profile?.full_name || user.email}!
            </motion.h1>
            <p className="text-primary-foreground/70">Your learning dashboard</p>
          </div>
          <Button onClick={signOut} variant="outline" className="border-primary-foreground/30 bg-transparent text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground">
            <LogOut className="w-4 h-4 mr-2" /> Sign Out
          </Button>
        </div>
      </section>

      <section className="py-12">
        <div className="container mx-auto px-4">
          {/* Quick Actions */}
          <div className="grid sm:grid-cols-2 gap-4 mb-8">
            <Link to="/assignments" className="bg-secondary/10 border-2 border-secondary/30 rounded-xl p-5 flex items-center gap-4 hover:bg-secondary/20 transition-colors group">
              <ClipboardList className="w-8 h-8 text-secondary" />
              <div>
                <p className="font-display font-bold text-foreground">Weekly Assignment</p>
                <p className="text-sm text-muted-foreground">Complete your adaptive assignment</p>
              </div>
              <ArrowRight className="w-5 h-5 text-muted-foreground ml-auto group-hover:text-secondary transition-colors" />
            </Link>
            <Link to="/placement-test" className="bg-primary/5 border-2 border-primary/20 rounded-xl p-5 flex items-center gap-4 hover:bg-primary/10 transition-colors group">
              <BookOpen className="w-8 h-8 text-primary" />
              <div>
                <p className="font-display font-bold text-foreground">Placement Test</p>
                <p className="text-sm text-muted-foreground">Find your German level</p>
              </div>
              <ArrowRight className="w-5 h-5 text-muted-foreground ml-auto group-hover:text-primary transition-colors" />
            </Link>
          </div>

          <div className="grid sm:grid-cols-3 gap-6 mb-12">
            <div className="bg-card rounded-xl p-6 shadow-card">
              <div className="flex items-center gap-3 mb-2">
                <BookOpen className="w-6 h-6 text-primary" />
                <span className="text-muted-foreground text-sm">Official Level</span>
              </div>
              <p className="font-display text-3xl font-bold text-foreground">{profile?.level || "A1"}</p>
              {profile?.requested_level && profile.requested_level !== profile.level && (
                <p className="text-xs text-muted-foreground mt-1">Requested: {profile.requested_level} · awaiting teacher review</p>
              )}
              {placement && (
                <p className="text-xs text-muted-foreground mt-1">Placement test: {placementLevel(placement.score, placement.total)} ({placement.score}/{placement.total})</p>
              )}
            </div>
            <div className="bg-card rounded-xl p-6 shadow-card">
              <div className="flex items-center gap-3 mb-2">
                <Trophy className="w-6 h-6 text-secondary" />
                <span className="text-muted-foreground text-sm">Quizzes Completed</span>
              </div>
              <p className="font-display text-3xl font-bold text-foreground">{totalQuizzes}</p>
            </div>
            <div className="bg-card rounded-xl p-6 shadow-card">
              <div className="flex items-center gap-3 mb-2">
                <Clock className="w-6 h-6 text-accent" />
                <span className="text-muted-foreground text-sm">Average Score</span>
              </div>
              <p className="font-display text-3xl font-bold text-foreground">{avgScore}%</p>
            </div>
          </div>

          <MyClasses userId={user.id} />

          {/* Certificate */}
          {registrations.length > 0 && (
            <div className="bg-card rounded-xl p-6 shadow-card mb-6">
              <h2 className="font-display text-xl font-bold text-foreground mb-4">My course registrations</h2>
              <ul className="space-y-2">
                {registrations.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-muted">
                    <span className="text-sm text-foreground">
                      <strong>{r.level}</strong> · {r.class_mode === "online" ? "Online" : "In-person"} · {r.preferred_time}
                      <span className="text-muted-foreground"> · {r.created_at ? new Date(r.created_at).toLocaleDateString() : ""}</span>
                    </span>
                    <span className={`text-xs font-semibold px-2.5 py-1 rounded-full capitalize ${regStyle[r.status] ?? "bg-muted text-foreground"}`}>{r.status}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <IssuedCertificates certificates={certificates} />
          {avgScore >= 70 && !certificates.some((c) => c.level === (profile?.level || "A1")) && (
            <CertificateEligibility level={profile?.level || "A1"} avgScore={avgScore} />
          )}

          <div className="bg-card rounded-xl p-8 shadow-card">
            <h2 className="font-display text-2xl font-bold text-foreground mb-6">Recent Quiz Results</h2>
            {quizResults.length === 0 ? (
              <p className="text-muted-foreground">No quizzes completed yet. Go to <Link to="/lessons" className="text-primary hover:underline">Lessons</Link> to start learning!</p>
            ) : (
              <div className="space-y-3">
                {quizResults.slice(0, 10).map((r) => (
                  <div key={r.id} className="flex items-center justify-between p-4 rounded-lg bg-muted">
                    <span className="font-medium text-foreground">
                      {r.lesson_id}
                      {!r.graded_on_server && <span className="ml-2 text-xs font-normal text-muted-foreground">(older result, not verified)</span>}
                    </span>
                    <span className={`font-bold ${r.score / r.total >= 0.7 ? "text-green-600" : "text-accent"}`}>
                      {r.score}/{r.total} ({Math.round((r.score / r.total) * 100)}%)
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};

export default Dashboard;
