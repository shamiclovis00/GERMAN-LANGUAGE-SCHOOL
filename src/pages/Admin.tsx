import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';

interface Registration {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  level: string;
  preferred_time: string;
  class_mode: string;
  status: string;
  created_at: string;
}

export default function AdminDashboard() {
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    checkAdminAndFetch();
  }, []);

  const checkAdminAndFetch = async () => {
    try {
      const { data, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;

      const user = data?.user;
      if (!user) {
        window.location.href = '/login';
        return;
      }

      const { data: roleData, error } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', user.id)
        .eq('role', 'admin')
        .single();

      if (error || !roleData) {
        console.log('Not an admin user', error);
        window.location.href = '/';
        return;
      }

      setIsAdmin(true);
      await fetchRegistrations();
    } catch (error) {
      console.error('Error checking admin:', error);
      window.location.href = '/';
    }
  };

  const fetchRegistrations = async () => {
    try {
      const { data, error } = await supabase
        .from('registrations')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching registrations:', error);
      } else {
        setRegistrations(data || []);
      }
    } catch (error) {
      console.error('Error:', error);
    } finally {
      setLoading(false);
    }
  };

  const updateStatus = async (id: string, status: string) => {
    try {
      const { error } = await supabase
        .from('registrations')
        .update({ status })
        .eq('id', id);

      if (error) {
        console.error('Error updating status:', error);
      } else {
        fetchRegistrations();
      }
    } catch (error) {
      console.error('Error:', error);
    }
  };

  if (loading) return <p>Loading...</p>;
  if (!isAdmin) return <p>Access Denied. You are not an admin.</p>;

  return (
    <div style={{ padding: '20px', fontFamily: 'Arial' }}>
      <h1>Admin Dashboard - Manage Registrations</h1>
      <p>Total Registrations: {registrations.length}</p>

      {registrations.length === 0 ? (
        <p>No registrations yet.</p>
      ) : (
        <table border={1} style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead>
            <tr style={{ backgroundColor: '#f0f0f0' }}>
              <th style={{ padding: '10px' }}>Name</th>
              <th style={{ padding: '10px' }}>Email</th>
              <th style={{ padding: '10px' }}>Phone</th>
              <th style={{ padding: '10px' }}>Level</th>
              <th style={{ padding: '10px' }}>Preferred Time</th>
              <th style={{ padding: '10px' }}>Class Mode</th>
              <th style={{ padding: '10px' }}>Status</th>
              <th style={{ padding: '10px' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {registrations.map((registration) => (
              <tr key={registration.id} style={{ borderBottom: '1px solid #ddd' }}>
                <td style={{ padding: '10px' }}>{registration.full_name}</td>
                <td style={{ padding: '10px' }}>{registration.email}</td>
                <td style={{ padding: '10px' }}>{registration.phone}</td>
                <td style={{ padding: '10px' }}>{registration.level}</td>
                <td style={{ padding: '10px' }}>{registration.preferred_time}</td>
                <td style={{ padding: '10px' }}>{registration.class_mode}</td>
                <td style={{ padding: '10px' }}>
                  <strong>{registration.status}</strong>
                </td>
                <td style={{ padding: '10px' }}>
                  {registration.status === 'pending' && (
                    <>
                      <button
                        onClick={() => updateStatus(registration.id, 'approved')}
                        style={{
                          marginRight: '5px',
                          padding: '5px 10px',
                          backgroundColor: '#4CAF50',
                          color: 'white',
                          border: 'none',
                          cursor: 'pointer',
                        }}
                      >
                        Approve
                      </button>
                      <button
                        onClick={() => updateStatus(registration.id, 'rejected')}
                        style={{
                          padding: '5px 10px',
                          backgroundColor: '#f44336',
                          color: 'white',
                          border: 'none',
                          cursor: 'pointer',
                        }}
                      >
                        Reject
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}