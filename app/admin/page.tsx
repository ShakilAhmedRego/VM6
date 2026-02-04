"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

interface UserProfile {
  id: string;
  email: string;
  name: string;
  company: string;
  credits: number;
  role: string;
  created_at: string;
}

interface Lead {
  id: string;
  lead_id: string;
  company_name: string;
  contact_name: string;
  industry: string;
  location: string;
  download_count: number;
  max_downloads: number;
}

export default function AdminDashboard() {
  const router = useRouter();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("users");
  const [showCreditModal, setShowCreditModal] = useState(false);
  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null);
  const [creditAmount, setCreditAmount] = useState("");

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      router.push("/login");
      return;
    }

    const { data: profileData } = await supabase
      .from("user_profiles")
      .select("*")
      .eq("id", session.user.id)
      .single();

    if (!profileData || profileData.role !== "admin") {
      router.push("/client");
      return;
    }

    setProfile(profileData);

    const { data: usersData } = await supabase
      .from("user_profiles")
      .select("*")
      .order("created_at", { ascending: false });

    if (usersData) setUsers(usersData);

    const { data: leadsData } = await supabase
      .from("leads")
      .select("*")
      .order("created_at", { ascending: false });

    if (leadsData) setLeads(leadsData);
    setLoading(false);
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push("/login");
  }

  async function grantCredits() {
    if (!selectedUser || !creditAmount) return;
    const amount = parseInt(creditAmount);

    await supabase.rpc("admin_grant_credits", {
      p_target_user_id: selectedUser.id,
      p_amount: amount,
      p_description: "Admin grant"
    });

    await loadData();
    setShowCreditModal(false);
    setCreditAmount("");
  }

  async function handleCSVUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    const text = await file.text();
    const lines = text.split("\n").filter(line => line.trim());
    const headers = lines[0].split(",").map(h => h.trim().toLowerCase());

    for (let i = 1; i < lines.length; i++) {
      const values = lines[i].split(",").map(v => v.trim().replace(/^"|"$/g, ""));
      const row: any = {};
      headers.forEach((h, idx) => row[h] = values[idx]);

      const leadId = "VM-" + String(Date.now()).slice(-5) + String(i).padStart(3, "0");
      
      await supabase.from("leads").insert({
        lead_id: leadId,
        company_name: row.company_name || row.company || "Unknown",
        contact_name: row.contact_name || row.contact || "",
        email: row.email || "",
        phone: row.phone || "",
        industry: row.industry || "",
        location: row.location || "",
        company_size: row.company_size || row.size || "",
        revenue_range: row.revenue_range || row.revenue || "",
        capital_need: row.capital_need || row.capital || "",
        max_downloads: 3
      });
    }

    await loadData();
    e.target.value = "";
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="w-10 h-10 border-4 border-slate-800 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200 px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full border-2 border-slate-800 flex items-center justify-center">
              <svg className="w-5 h-5 text-slate-800" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
              </svg>
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-800">VerifiedMeasure</h1>
              <p className="text-sm text-slate-500">Admin Dashboard</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <span className="px-3 py-1 bg-slate-800 text-white rounded-full text-sm font-medium">Admin</span>
            <span className="text-sm text-slate-600">{profile?.email}</span>
            <button onClick={handleLogout} className="text-slate-500 hover:text-slate-700">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
              </svg>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          <div className="bg-white rounded-2xl shadow-sm p-6">
            <div className="text-sm text-slate-500 mb-1">Total Users</div>
            <div className="text-3xl font-bold text-slate-800">{users.length}</div>
          </div>
          <div className="bg-white rounded-2xl shadow-sm p-6">
            <div className="text-sm text-slate-500 mb-1">Total Leads</div>
            <div className="text-3xl font-bold text-slate-800">{leads.length}</div>
          </div>
          <div className="bg-white rounded-2xl shadow-sm p-6">
            <div className="text-sm text-slate-500 mb-1">Available Leads</div>
            <div className="text-3xl font-bold text-green-600">{leads.filter(l => l.download_count < l.max_downloads).length}</div>
          </div>
          <div className="bg-white rounded-2xl shadow-sm p-6">
            <div className="text-sm text-slate-500 mb-1">Total Credits</div>
            <div className="text-3xl font-bold text-slate-800">{users.reduce((sum, u) => sum + u.credits, 0)}</div>
          </div>
        </div>

        <div className="flex gap-4 mb-6">
          <button onClick={() => setActiveTab("users")} className={"px-6 py-2 rounded-xl font-medium " + (activeTab === "users" ? "bg-slate-800 text-white" : "bg-white text-slate-600")}>Users</button>
          <button onClick={() => setActiveTab("leads")} className={"px-6 py-2 rounded-xl font-medium " + (activeTab === "leads" ? "bg-slate-800 text-white" : "bg-white text-slate-600")}>Leads</button>
        </div>

        {activeTab === "users" && (
          <div className="bg-white rounded-2xl shadow-sm p-6">
            <h2 className="text-xl font-bold text-slate-800 mb-6">User Management</h2>
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-200 text-left">
                  <th className="pb-3 font-medium text-slate-600">Email</th>
                  <th className="pb-3 font-medium text-slate-600">Role</th>
                  <th className="pb-3 font-medium text-slate-600">Credits</th>
                  <th className="pb-3 font-medium text-slate-600">Joined</th>
                  <th className="pb-3 font-medium text-slate-600">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map(user => (
                  <tr key={user.id}>
                    <td className="py-3 text-slate-800">{user.email}</td>
                    <td className="py-3">
                      <span className={"px-2 py-1 rounded-full text-xs font-medium " + (user.role === "admin" ? "bg-slate-800 text-white" : "bg-slate-100 text-slate-600")}>{user.role}</span>
                    </td>
                    <td className="py-3 font-medium text-slate-800">{user.credits}</td>
                    <td className="py-3 text-slate-500 text-sm">{new Date(user.created_at).toLocaleDateString()}</td>
                    <td className="py-3">
                      <button
                        onClick={() => { setSelectedUser(user); setShowCreditModal(true); }}
                        className="px-3 py-1 bg-green-100 text-green-700 rounded-lg text-sm font-medium hover:bg-green-200"
                      >
                        + Credits
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === "leads" && (
          <div className="bg-white rounded-2xl shadow-sm p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-bold text-slate-800">Lead Management</h2>
              <label className="cursor-pointer">
                <input type="file" accept=".csv" onChange={handleCSVUpload} className="hidden" />
                <span className="flex items-center gap-2 px-4 py-2 bg-slate-800 text-white rounded-xl font-medium hover:bg-slate-700">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                  </svg>
                  Upload CSV
                </span>
              </label>
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left">
                  <th className="pb-3 font-medium text-slate-600">Lead ID</th>
                  <th className="pb-3 font-medium text-slate-600">Company</th>
                  <th className="pb-3 font-medium text-slate-600">Contact</th>
                  <th className="pb-3 font-medium text-slate-600">Industry</th>
                  <th className="pb-3 font-medium text-slate-600">Downloads</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {leads.slice(0, 50).map(lead => (
                  <tr key={lead.id}>
                    <td className="py-2 text-slate-500">{lead.lead_id}</td>
                    <td className="py-2 font-medium text-slate-800">{lead.company_name}</td>
                    <td className="py-2 text-slate-600">{lead.contact_name}</td>
                    <td className="py-2 text-slate-600">{lead.industry}</td>
                    <td className="py-2 text-slate-600">{lead.download_count}/{lead.max_downloads}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>

      {showCreditModal && selectedUser && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl p-6 w-full max-w-md mx-4">
            <h3 className="text-xl font-bold text-slate-800 mb-4">Grant Credits</h3>
            <p className="text-slate-600 mb-2">User: <strong>{selectedUser.email}</strong></p>
            <p className="text-sm text-slate-500 mb-4">Current: {selectedUser.credits} credits</p>
            <input
              type="number"
              value={creditAmount}
              onChange={(e) => setCreditAmount(e.target.value)}
              placeholder="Amount"
              className="w-full px-4 py-3 border border-slate-200 rounded-xl mb-4"
            />
            <div className="flex gap-3">
              <button onClick={() => setShowCreditModal(false)} className="flex-1 px-4 py-2 border border-slate-200 rounded-xl">Cancel</button>
              <button onClick={grantCredits} className="flex-1 px-4 py-2 bg-slate-800 text-white rounded-xl font-medium">Grant</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
