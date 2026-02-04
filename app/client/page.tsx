"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

interface Lead {
  id: string;
  lead_id: string;
  company_name: string;
  contact_name: string;
  email: string;
  phone: string;
  industry: string;
  location: string;
  company_size: string;
  revenue_range: string;
  capital_need: string;
  is_premium: boolean;
  max_downloads: number;
  download_count: number;
}

interface UserProfile {
  id: string;
  email: string;
  credits: number;
  role: string;
}

interface Transaction {
  id: string;
  amount: number;
  type: string;
  created_at: string;
}

export default function ClientDashboard() {
  const router = useRouter();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [downloadedLeads, setDownloadedLeads] = useState<Set<string>>(new Set());
  const [selectedLeads, setSelectedLeads] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [industryFilter, setIndustryFilter] = useState("");
  const [locationFilter, setLocationFilter] = useState("");
  const [sizeFilter, setSizeFilter] = useState("");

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

    if (profileData) {
      setProfile(profileData);
      if (profileData.role === "admin") {
        router.push("/admin");
        return;
      }
    }

    const { data: leadsData } = await supabase
      .from("leads")
      .select("*")
      .order("created_at", { ascending: false });

    if (leadsData) setLeads(leadsData);

    const { data: downloads } = await supabase
      .from("download_history")
      .select("lead_id")
      .eq("user_id", session.user.id);

    if (downloads) {
      setDownloadedLeads(new Set(downloads.map(d => d.lead_id)));
    }

    const { data: txData } = await supabase
      .from("credit_transactions")
      .select("*")
      .eq("user_id", session.user.id)
      .order("created_at", { ascending: false })
      .limit(10);

    if (txData) setTransactions(txData);
    setLoading(false);
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push("/login");
  }

  function toggleLeadSelection(leadId: string) {
    const newSelected = new Set(selectedLeads);
    if (newSelected.has(leadId)) {
      newSelected.delete(leadId);
    } else {
      newSelected.add(leadId);
    }
    setSelectedLeads(newSelected);
  }

  function selectAllFiltered() {
    const filtered = getFilteredLeads();
    const newSelected = new Set<string>();
    filtered.forEach(lead => newSelected.add(lead.id));
    setSelectedLeads(newSelected);
  }

  function getFilteredLeads() {
    let filtered = [...leads];
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      filtered = filtered.filter(lead =>
        lead.company_name.toLowerCase().includes(term) ||
        lead.contact_name?.toLowerCase().includes(term) ||
        lead.email?.toLowerCase().includes(term)
      );
    }
    if (industryFilter) filtered = filtered.filter(lead => lead.industry === industryFilter);
    if (locationFilter) filtered = filtered.filter(lead => lead.location === locationFilter);
    if (sizeFilter) filtered = filtered.filter(lead => lead.company_size === sizeFilter);
    return filtered;
  }

  async function downloadSelectedLeads() {
    if (selectedLeads.size === 0) return;
    setDownloading(true);

    const leadsToDownload = leads.filter(l => selectedLeads.has(l.id));
    let creditsNeeded = 0;
    leadsToDownload.forEach(lead => {
      if (!downloadedLeads.has(lead.id)) creditsNeeded++;
    });

    if (creditsNeeded > (profile?.credits || 0)) {
      alert("Insufficient credits. Need " + creditsNeeded + ", have " + (profile?.credits || 0));
      setDownloading(false);
      return;
    }

    for (const lead of leadsToDownload) {
      if (!downloadedLeads.has(lead.id)) {
        await supabase.rpc("purchase_lead", { p_lead_id: lead.id });
      }
    }

    const headers = ["Lead ID", "Company", "Contact", "Email", "Phone", "Industry", "Location", "Size", "Revenue", "Capital Need"];
    const rows = leadsToDownload.map(lead => [
      lead.lead_id, lead.company_name, lead.contact_name, lead.email, lead.phone,
      lead.industry, lead.location, lead.company_size, lead.revenue_range, lead.capital_need
    ]);
    const csvContent = [headers, ...rows].map(row => row.map(cell => "\"" + (cell || "") + "\"").join(",")).join("\n");
    
    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "leads_" + new Date().toISOString().split("T")[0] + ".csv";
    a.click();

    await loadData();
    setSelectedLeads(new Set());
    setDownloading(false);
  }

  const filteredLeads = getFilteredLeads();
  const industries = [...new Set(leads.map(l => l.industry).filter(Boolean))];
  const locations = [...new Set(leads.map(l => l.location).filter(Boolean))];
  const sizes = [...new Set(leads.map(l => l.company_size).filter(Boolean))];
  const newClaimsCount = Array.from(selectedLeads).filter(id => !downloadedLeads.has(id)).length;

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
            <div className="w-10 h-10 rounded-full border-2 border-slate-300 flex items-center justify-center">
              <svg className="w-5 h-5 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
              </svg>
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-800">VerifiedMeasure</h1>
              <p className="text-sm text-slate-500">Lead Distribution Platform</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <span className="px-3 py-1 bg-slate-100 rounded-full text-sm font-medium text-slate-600">Client</span>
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
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-6">
            <div className="bg-white rounded-2xl shadow-sm p-6">
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-lg font-semibold text-slate-800">Token Balance</h2>
                <span className="px-2 py-1 bg-green-100 text-green-700 text-xs font-medium rounded-full">Active</span>
              </div>
              <p className="text-sm text-slate-500 mb-4">1 token = 1 new lead access. Re-downloads are free.</p>
              <div className="text-5xl font-bold text-slate-800 mb-6">{profile?.credits ?? 0}</div>
              <button className="w-full flex items-center justify-center gap-2 bg-slate-800 text-white py-3 rounded-xl font-medium hover:bg-slate-700">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                </svg>
                Buy Tokens (demo)
              </button>
            </div>

            <div className="bg-white rounded-2xl shadow-sm p-6">
              <h3 className="font-semibold text-slate-800 mb-4">Stats</h3>
              <div className="space-y-3">
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">Available leads</span>
                  <span className="font-medium text-slate-700">{leads.length}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">My downloads</span>
                  <span className="font-medium text-slate-700">{downloadedLeads.size}</span>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl shadow-sm p-6">
              <h3 className="font-semibold text-slate-800 mb-4">Recent Transactions</h3>
              <div className="space-y-2">
                {transactions.slice(0, 5).map(tx => (
                  <div key={tx.id} className="flex justify-between text-sm py-2 border-b border-slate-100">
                    <span className="text-slate-600">{tx.type}</span>
                    <span className={tx.amount > 0 ? "text-green-600 font-medium" : "text-slate-800 font-medium"}>
                      {tx.amount > 0 ? "+" : ""}{tx.amount}
                    </span>
                  </div>
                ))}
                {transactions.length === 0 && <p className="text-sm text-slate-400">No transactions yet</p>}
              </div>
            </div>
          </div>

          <div className="lg:col-span-2">
            <div className="bg-white rounded-2xl shadow-sm p-6">
              <div className="mb-6">
                <h2 className="text-xl font-bold text-slate-800 mb-2">Lead Browser</h2>
                <p className="text-sm text-slate-500">Select leads and download CSV. First download costs 1 token, re-downloads are free.</p>
              </div>

              <div className="flex flex-wrap gap-3 mb-4">
                <input
                  type="text"
                  placeholder="Search..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="flex-1 min-w-[200px] px-4 py-2 border border-slate-200 rounded-xl"
                />
                <select value={industryFilter} onChange={(e) => setIndustryFilter(e.target.value)} className="px-4 py-2 border border-slate-200 rounded-xl">
                  <option value="">All Industries</option>
                  {industries.map(i => <option key={i} value={i}>{i}</option>)}
                </select>
                <select value={locationFilter} onChange={(e) => setLocationFilter(e.target.value)} className="px-4 py-2 border border-slate-200 rounded-xl">
                  <option value="">All Locations</option>
                  {locations.map(l => <option key={l} value={l}>{l}</option>)}
                </select>
                <select value={sizeFilter} onChange={(e) => setSizeFilter(e.target.value)} className="px-4 py-2 border border-slate-200 rounded-xl">
                  <option value="">All Sizes</option>
                  {sizes.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>

              <div className="flex items-center justify-between mb-4">
                <div className="flex gap-3">
                  <button onClick={selectAllFiltered} className="px-4 py-2 border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50">Select All</button>
                  <button onClick={() => setSelectedLeads(new Set())} className="px-4 py-2 text-slate-500">Clear</button>
                </div>
                <span className="text-sm text-slate-500">Showing {filteredLeads.length} leads</span>
              </div>

              <div className="flex items-center justify-between bg-slate-50 rounded-xl p-4 mb-4">
                <div className="flex gap-6">
                  <span className="text-sm"><span className="text-slate-500">Selected:</span> <span className="font-semibold">{selectedLeads.size}</span></span>
                  <span className="text-sm"><span className="text-slate-500">Token cost:</span> <span className="font-semibold">{newClaimsCount}</span></span>
                </div>
                <button
                  onClick={downloadSelectedLeads}
                  disabled={selectedLeads.size === 0 || downloading}
                  className="flex items-center gap-2 bg-slate-800 text-white px-6 py-2 rounded-xl font-medium hover:bg-slate-700 disabled:opacity-50"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                  </svg>
                  {downloading ? "Processing..." : "Download CSV"}
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-slate-200 text-left">
                      <th className="pb-3 pr-4"></th>
                      <th className="pb-3 pr-4 font-medium text-slate-600">Company</th>
                      <th className="pb-3 pr-4 font-medium text-slate-600">Contact</th>
                      <th className="pb-3 pr-4 font-medium text-slate-600">Industry</th>
                      <th className="pb-3 pr-4 font-medium text-slate-600">Location</th>
                      <th className="pb-3 font-medium text-slate-600">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredLeads.slice(0, 50).map(lead => {
                      const isDownloaded = downloadedLeads.has(lead.id);
                      return (
                        <tr key={lead.id} className="hover:bg-slate-50">
                          <td className="py-3 pr-4">
                            <input
                              type="checkbox"
                              checked={selectedLeads.has(lead.id)}
                              onChange={() => toggleLeadSelection(lead.id)}
                              className="w-4 h-4 rounded border-slate-300"
                            />
                          </td>
                          <td className="py-3 pr-4">
                            <div className="font-medium text-slate-800">{lead.company_name}</div>
                            <div className="text-sm text-slate-500">{lead.lead_id}</div>
                          </td>
                          <td className="py-3 pr-4">
                            <div className="text-slate-700">{lead.contact_name}</div>
                            <div className="text-sm text-slate-500">{lead.email}</div>
                          </td>
                          <td className="py-3 pr-4 text-slate-600">{lead.industry}</td>
                          <td className="py-3 pr-4 text-slate-600">{lead.location}</td>
                          <td className="py-3">
                            <span className={"px-2 py-1 rounded-full text-xs font-medium " + (isDownloaded ? "bg-blue-100 text-blue-700" : "bg-green-100 text-green-700")}>
                              {isDownloaded ? "downloaded" : "available"}
                            </span>
                            <span className="text-xs text-slate-400 ml-2">dl: {lead.download_count}/{lead.max_downloads}</span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {filteredLeads.length === 0 && <p className="text-center text-slate-500 py-8">No leads found</p>}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
