"use client";

import { useState } from "react";
import { 
  Users, 
  Search, 
  Filter, 
  ExternalLink, 
  ShieldCheck, 
  AlertTriangle, 
  Clock, 
  CheckCircle2,
  CalendarDays,
  Wallet,
  X,
  Copy,
  Check,
  Trash2,
  MoreVertical
} from "lucide-react";
import { toast } from "sonner";

export function AdminGroupsClient({ 
  groups,
  isSuperAdmin = false 
}: { 
  groups: any[];
  isSuperAdmin?: boolean;
}) {
  const [groupList, setGroupList] = useState<any[]>(groups || []);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [inspectingGroup, setInspectingGroup] = useState<any | null>(null);
  const [deletingGroup, setDeletingGroup] = useState<any | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [openMenuGroupId, setOpenMenuGroupId] = useState<string | null>(null);

  const copyId = (id: string) => {
    navigator.clipboard.writeText(id);
    setCopiedId(id);
    toast.success("Circle ID copied to clipboard!");
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleDeleteCircle = async () => {
    if (!deletingGroup) return;
    setIsDeleting(true);
    try {
      const res = await fetch(`/api/admin/groups?id=${encodeURIComponent(deletingGroup.id)}`, {
        method: "DELETE"
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to delete circle.");
      }
      toast.success(data.message || `Circle "${deletingGroup.name}" deleted successfully.`);
      setGroupList(prev => prev.filter(g => g.id !== deletingGroup.id));
      if (inspectingGroup?.id === deletingGroup.id) {
        setInspectingGroup(null);
      }
      setDeletingGroup(null);
    } catch (err: any) {
      toast.error(err.message || "Failed to delete circle.");
    } finally {
      setIsDeleting(false);
    }
  };

  const filteredGroups = groupList.filter((g) => {
    const matchesSearch = 
      g.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      g.id?.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesStatus = filterStatus === "all" || g.status === filterStatus;

    return matchesSearch && matchesStatus;
  });

  return (
    <div className="w-full space-y-6">
      
      {/* Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-[#0B3022]/10 shadow-xs">
        <div className="relative w-full sm:flex-1">
          <Search className="absolute left-3.5 top-3 h-4 w-4 text-[#0B3022]/40" />
          <input
            type="text"
            placeholder="Search by circle name or ID..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-[#F3EEE3]/40 border border-[#0B3022]/15 rounded-xl pl-10 pr-4 py-2.5 text-sm font-medium text-[#0B3022] placeholder-[#0B3022]/40 focus:outline-none focus:border-[#D4A843]"
          />
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
          {["all", "active", "pending", "completed"].map((status) => (
            <button
              key={status}
              onClick={() => setFilterStatus(status)}
              className={`px-3.5 py-2 rounded-xl text-sm font-bold capitalize transition-all cursor-pointer ${
                filterStatus === status
                  ? "bg-[#0B3022] text-[#F3EEE3] shadow-xs"
                  : "bg-[#F3EEE3]/60 text-[#0B3022]/70 hover:text-[#0B3022] hover:bg-[#F3EEE3]"
              }`}
            >
              {status} ({status === "all" ? groupList.length : groupList.filter(g => g.status === status).length})
            </button>
          ))}
        </div>
      </div>

      {/* Groups Table */}
      <div className="bg-white border border-[#0B3022]/10 rounded-2xl overflow-hidden shadow-xs">
        {filteredGroups.length === 0 ? (
          <div className="p-16 text-center text-[#0B3022]/60 text-sm">
            No contribution circles matching the current criteria.
          </div>
        ) : (
          <div className="overflow-x-auto min-h-[360px] pb-24">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#F3EEE3]/60 text-[#0B3022]/75 font-mono uppercase tracking-wider border-b border-[#0B3022]/10 text-xs font-bold">
                  <th className="px-6 py-4">Circle Details</th>
                  <th className="px-6 py-4">Contribution &amp; Pool</th>
                  <th className="px-6 py-4">Roster Capacity</th>
                  <th className="px-6 py-4">Cycle Frequency</th>
                  <th className="px-6 py-4">Status</th>
                  <th className="px-6 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0B3022]/10">
                {filteredGroups.map((group, index) => {
                  const contrib = Number(group.contribution_amount || 0);
                  const maxMem = Number(group.max_members || 1);
                  const poolSize = contrib * maxMem;
                  const memberCount = group.memberships?.length || 0;
                  const isNearBottom = filteredGroups.length > 1 && index >= filteredGroups.length - 2;

                  return (
                    <tr key={group.id} className="hover:bg-[#F3EEE3]/30 transition-colors">
                      <td className="px-6 py-4">
                        <p className="font-bold text-[#0B3022] text-sm sm:text-base">
                          {group.name}
                        </p>
                        <p className="text-xs font-mono text-[#0B3022]/65 mt-0.5 truncate max-w-[220px]">
                          ID: {group.id}
                        </p>
                      </td>

                      <td className="px-6 py-4">
                        <p className="font-bold text-[#0B3022] font-mono text-sm sm:text-base">
                          ₦{contrib.toLocaleString()} <span className="text-xs text-[#0B3022]/60 font-normal">/turn</span>
                        </p>
                        <p className="text-xs text-[#0B3022]/75 font-mono mt-0.5">
                          Pool: ₦{poolSize.toLocaleString()}
                        </p>
                      </td>

                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm sm:text-base text-[#0B3022]">
                            {memberCount} / {maxMem}
                          </span>
                          <span className="text-xs text-[#0B3022]/70 font-medium">seats</span>
                        </div>
                        <div className="w-28 bg-[#F3EEE3] h-2 rounded-full mt-2 overflow-hidden">
                          <div 
                            className="bg-[#D4A843] h-full rounded-full transition-all"
                            style={{ width: `${Math.min(100, Math.round((memberCount / maxMem) * 100))}%` }}
                          />
                        </div>
                      </td>

                      <td className="px-6 py-4">
                        <span className="capitalize font-semibold text-xs sm:text-sm text-[#0B3022]/85">
                          {group.frequency || "Monthly"}
                        </span>
                        <p className="text-xs text-[#0B3022]/60 mt-0.5">
                          {maxMem} Rounds Total
                        </p>
                      </td>

                      <td className="px-6 py-4">
                        <span className={`px-3 py-1 rounded-full text-xs font-mono font-bold capitalize ${
                          group.status === "active"
                            ? "bg-emerald-500/10 text-emerald-800 border border-emerald-500/20"
                            : group.status === "completed"
                            ? "bg-blue-500/10 text-blue-800 border border-blue-500/20"
                            : "bg-amber-500/10 text-amber-800 border border-amber-500/20"
                        }`}>
                          {group.status}
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="px-5 py-4 text-right">
                        <div className="flex items-center justify-end">
                          <div className="relative inline-block text-left">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenMenuGroupId(openMenuGroupId === group.id ? null : group.id);
                              }}
                              className={`p-1.5 rounded-lg transition-colors border cursor-pointer ${
                                openMenuGroupId === group.id
                                  ? "bg-[#F3EEE3] text-[#0B3022] border-[#0B3022]/20 shadow-xs"
                                  : "text-[#0B3022]/60 hover:text-[#0B3022] hover:bg-[#F3EEE3]/80 border-transparent hover:border-[#0B3022]/10"
                              }`}
                              title="Circle Actions"
                            >
                              <MoreVertical className="h-4 w-4" />
                            </button>

                            {openMenuGroupId === group.id && (
                              <>
                                {/* Invisible backdrop to dismiss menu */}
                                <div
                                  className="fixed inset-0 z-30"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setOpenMenuGroupId(null);
                                  }}
                                />

                                {/* Mini Dropdown Menu - Anchored directly to button */}
                                <div className={`absolute right-0 z-40 w-52 bg-[#0B3022] border border-[#D4A843]/30 rounded-xl shadow-2xl py-1 text-left animate-in fade-in zoom-in-95 duration-100 backdrop-blur-xl ${
                                  isNearBottom ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
                                }`}>
                                <div className="px-3 py-1.5 border-b border-white/10 mb-1">
                                  <p className="text-[10px] font-mono uppercase tracking-wider text-[#F3EEE3]/60">Circle Actions</p>
                                  <p className="text-xs font-bold text-[#F3EEE3] truncate">{group.name}</p>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuGroupId(null);
                                    setInspectingGroup(group);
                                  }}
                                  className="w-full px-3 py-2 text-xs font-semibold text-[#F3EEE3]/80 hover:text-white hover:bg-white/10 flex items-center gap-2.5 transition-colors cursor-pointer"
                                >
                                  <ShieldCheck className="h-3.5 w-3.5 text-[#D4A843]" />
                                  <span>Inspect Circle</span>
                                </button>

                                <a
                                  href={`/dashboard/groups/${group.id}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={() => setOpenMenuGroupId(null)}
                                  className="w-full px-3 py-2 text-xs font-semibold text-[#F3EEE3]/80 hover:text-white hover:bg-white/10 flex items-center gap-2.5 transition-colors"
                                >
                                  <ExternalLink className="h-3.5 w-3.5 text-[#D4A843]" />
                                  <span>Open Live Circle</span>
                                </a>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuGroupId(null);
                                    copyId(group.id);
                                  }}
                                  className="w-full px-3 py-2 text-xs font-semibold text-[#F3EEE3]/80 hover:text-white hover:bg-white/10 flex items-center gap-2.5 transition-colors cursor-pointer"
                                >
                                  {copiedId === group.id ? (
                                    <Check className="h-3.5 w-3.5 text-[#D4A843]" />
                                  ) : (
                                    <Copy className="h-3.5 w-3.5 text-[#F3EEE3]/60" />
                                  )}
                                  <span>Copy Circle ID</span>
                                </button>

                                <a
                                  href={`/invite/${group.id}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={() => setOpenMenuGroupId(null)}
                                  className="w-full px-3 py-2 text-xs font-semibold text-[#F3EEE3]/80 hover:text-white hover:bg-white/10 flex items-center gap-2.5 transition-colors"
                                >
                                  <ExternalLink className="h-3.5 w-3.5 text-[#D4A843]" />
                                  <span>Public Invite Link</span>
                                </a>

                                {isSuperAdmin && (
                                  <>
                                    <div className="my-1 border-t border-white/10" />

                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuGroupId(null);
                                        setDeletingGroup(group);
                                      }}
                                      className="w-full px-3 py-2 text-xs font-semibold text-red-300 hover:bg-red-500/20 flex items-center gap-2.5 transition-colors cursor-pointer"
                                    >
                                      <Trash2 className="h-3.5 w-3.5 text-red-400" />
                                      <span>Delete Circle</span>
                                    </button>
                                  </>
                                )}
                              </div>
                            </>
                          )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* In-App Circle Inspector Modal (Keeps Admin in Backoffice) */}
      {inspectingGroup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-[#0B3022] border border-[#D4A843]/30 rounded-3xl w-full max-w-xl overflow-hidden shadow-2xl animate-in zoom-in-95 duration-150 p-6 space-y-6 text-[#F3EEE3]">
            <div className="flex items-start justify-between border-b border-white/10 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[#D4A843]/15 border border-[#D4A843]/30 flex items-center justify-center text-[#D4A843]">
                  <Users className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white tracking-tight">{inspectingGroup.name}</h3>
                  <p className="text-xs text-[#F3EEE3]/60 font-mono">Circle ID: {inspectingGroup.id}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectingGroup(null)}
                className="p-1.5 text-[#F3EEE3]/60 hover:text-white rounded-lg hover:bg-white/10 transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div className="bg-white/5 p-3 rounded-xl border border-white/10">
                <span className="text-[#F3EEE3]/60 text-[10px] uppercase font-mono">Contribution</span>
                <p className="text-[#D4A843] font-bold font-mono text-sm mt-0.5">
                  ₦{Number(inspectingGroup.contribution_amount || 0).toLocaleString()}
                </p>
              </div>

              <div className="bg-white/5 p-3 rounded-xl border border-white/10">
                <span className="text-[#F3EEE3]/60 text-[10px] uppercase font-mono">Total Pool Size</span>
                <p className="text-white font-bold font-mono text-sm mt-0.5">
                  ₦{(Number(inspectingGroup.contribution_amount || 0) * Number(inspectingGroup.max_members || 1)).toLocaleString()}
                </p>
              </div>

              <div className="bg-white/5 p-3 rounded-xl border border-white/10">
                <span className="text-[#F3EEE3]/60 text-[10px] uppercase font-mono">Occupancy</span>
                <p className="text-white font-bold text-sm mt-0.5">
                  {inspectingGroup.memberships?.length || 0} / {inspectingGroup.max_members || 1} Members
                </p>
              </div>

              <div className="bg-white/5 p-3 rounded-xl border border-white/10">
                <span className="text-[#F3EEE3]/60 text-[10px] uppercase font-mono">Cycle Cadence</span>
                <p className="text-[#F3EEE3]/90 font-bold capitalize mt-0.5">{inspectingGroup.frequency || "Monthly"}</p>
              </div>

              <div className="bg-white/5 p-3 rounded-xl border border-white/10">
                <span className="text-[#F3EEE3]/60 text-[10px] uppercase font-mono">Operational Status</span>
                <p className="text-[#D4A843] font-bold capitalize mt-0.5">{inspectingGroup.status || "Pending"}</p>
              </div>

              <div className="bg-white/5 p-3 rounded-xl border border-white/10">
                <span className="text-[#F3EEE3]/60 text-[10px] uppercase font-mono">Created On</span>
                <p className="text-[#F3EEE3]/80 font-medium mt-0.5">
                  {inspectingGroup.created_at ? new Date(inspectingGroup.created_at).toLocaleDateString() : "Recent"}
                </p>
              </div>
            </div>

            <div className="bg-white/5 p-4 rounded-xl border border-white/10 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#F3EEE3]/90">Admin Trustee Reference</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(inspectingGroup.admin_id || inspectingGroup.id);
                    setCopied(true);
                    toast.success("Copied ID to clipboard");
                    setTimeout(() => setCopied(false), 2000);
                  }}
                  className="text-[11px] text-[#D4A843] hover:underline flex items-center gap-1 font-mono"
                >
                  {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  <span>{copied ? "Copied" : "Copy ID"}</span>
                </button>
              </div>
              <p className="text-xs font-mono text-[#F3EEE3]/70 truncate">
                {inspectingGroup.admin_id ? `Admin UID: ${inspectingGroup.admin_id}` : "System Pool"}
              </p>
            </div>

            <div className="flex items-center justify-between pt-2">
              {isSuperAdmin ? (
                <button
                  type="button"
                  onClick={() => {
                    const grp = inspectingGroup;
                    setInspectingGroup(null);
                    setDeletingGroup(grp);
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-300 border border-red-500/30 text-xs font-bold transition-colors cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete Circle</span>
                </button>
              ) : <div />}

              <button
                type="button"
                onClick={() => setInspectingGroup(null)}
                className="px-5 py-2.5 rounded-xl bg-[#D4A843] hover:bg-[#dfba59] text-[#0B3022] font-bold text-xs transition-colors cursor-pointer"
              >
                Close Audit View
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Super Admin Delete Confirmation Modal */}
      {deletingGroup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-[#0B3022] border border-red-500/40 rounded-3xl w-full max-w-md overflow-hidden shadow-2xl animate-in zoom-in-95 duration-150 p-6 space-y-5 text-[#F3EEE3]">
            <div className="flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-red-500/15 border border-red-500/30 flex items-center justify-center text-red-400 shrink-0">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white tracking-tight">
                  Permanently Delete Circle?
                </h3>
                <p className="text-xs text-[#F3EEE3]/70 mt-1 leading-relaxed">
                  You are about to delete <strong className="text-white">{deletingGroup.name}</strong>.
                </p>
                <p className="text-[11px] font-mono text-[#F3EEE3]/50 mt-0.5">
                  ID: {deletingGroup.id}
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-red-950/40 border border-red-500/30 text-[11px] text-red-200 space-y-1.5 leading-relaxed">
              <p className="font-bold flex items-center gap-1.5 text-red-400">
                <span>⚠️ Super Administrator Irreversible Action</span>
              </p>
              <p className="text-[#F3EEE3]/70">
                This will permanently eradicate this circle from the platform, remove all member seats ({deletingGroup.memberships?.length || 0} members), and purge all rotational ledger records.
              </p>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeletingGroup(null)}
                className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-[#F3EEE3] text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer border border-white/10"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleDeleteCircle}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer shadow-lg shadow-red-950/50"
              >
                {isDeleting ? (
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <Trash2 className="w-4 h-4" />
                )}
                <span>{isDeleting ? "Deleting Circle..." : "Confirm & Delete Circle"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
