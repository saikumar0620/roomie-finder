import { useState } from 'react';
import { useAuthStore } from '../../../store/useAuthStore';
import { useUpdateShareStatus, useDeleteExpense } from '../../../hooks/useExpenses';
import clsx from 'clsx';

export default function ExpenseList({ roomId, expenses, shares, members }) {
  const { user } = useAuthStore();
  const updateStatusMutation = useUpdateShareStatus(roomId);
  const deleteExpenseMutation = useDeleteExpense(roomId);
  const [deletingId, setDeletingId] = useState(null);
  const [statusFilter, setStatusFilter] = useState('all');

  const exportCsv = () => {
    const headers = ['Date', 'Category', 'Description', 'Amount (INR)', 'Paid By', 'Status'];
    const rows = expenses.map((exp) => {
      const expShares = shares.filter((s) => s.expense_id === exp.$id);
      const settled = expShares.length > 0 && expShares.every((s) => s.is_paid);
      const creatorName = getMember(exp.created_by).name;
      return [
        new Date(exp.$createdAt).toLocaleDateString('en-IN'),
        exp.category || 'Other',
        `"${String(exp.description || '').replace(/"/g, '""')}"`,
        Number(exp.amount || 0).toFixed(2),
        `"${String(creatorName).replace(/"/g, '""')}"`,
        settled ? 'Settled' : 'Unsettled',
      ].join(',');
    });
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `roomie-expenses-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const getMember = (id) => members.find(m => m.$id === id) || { name: 'Unknown' };

  const handleMarkPaid = async (shareId, currentStatus) => {
    try {
      await updateStatusMutation.mutateAsync({ shareId, is_paid: !currentStatus });
    } catch (e) {
      console.error(e);
    }
  };

  const handleDeleteExpense = async (expenseId) => {
    setDeletingId(expenseId);
    try {
      await deleteExpenseMutation.mutateAsync(expenseId);
    } catch (e) {
      console.error(e);
    } finally {
      setDeletingId(null);
    }
  };

  if (!expenses || expenses.length === 0) {
    return (
      <div className="card fade-up p-6 text-center text-[var(--tx2)] border-dashed">
        No expenses found.
      </div>
    );
  }

  const filteredExpenses = expenses.filter((exp) => {
    if (statusFilter === 'all') return true;
    const expShares = shares.filter((s) => s.expense_id === exp.$id);
    const settled = expShares.length > 0 && expShares.every((s) => s.is_paid);
    return statusFilter === 'settled' ? settled : !settled;
  });

  return (
    <div className="flex flex-col gap-5 fade-up">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-lg font-semibold text-[var(--tx)] tracking-tight m-0">Recent expenses</h3>
          <span className="text-xs font-medium text-zinc-500 bg-zinc-100 dark:bg-zinc-800 px-2.5 py-1 rounded-full">
            {filteredExpenses.length}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {['all', 'unsettled', 'settled'].map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setStatusFilter(f)}
              className="px-2.5 py-1 rounded-full text-xs font-semibold border cursor-pointer capitalize transition-all"
              style={{
                background: statusFilter === f ? 'var(--p)' : 'var(--sur2)',
                color: statusFilter === f ? '#fff' : 'var(--tx2)',
                borderColor: statusFilter === f ? 'var(--p)' : 'var(--bdr)',
              }}
            >
              {f}
            </button>
          ))}
          <button
            type="button"
            onClick={exportCsv}
            className="btn btn-o text-xs py-1 px-2.5"
            title="Download expenses CSV"
          >
            ⬇ Export CSV
          </button>
        </div>
      </div>

      {filteredExpenses.length === 0 && (
        <div className="card p-6 text-center text-sm text-[var(--tx2)]">
          No {statusFilter} expenses found.
        </div>
      )}
      
      <div className="grid grid-cols-1 gap-4">
        {filteredExpenses.map(expense => {
          const expenseShares = shares.filter(s => s.expense_id === expense.$id);
          const creator = getMember(expense.created_by);
          const isCreator = user?.$id === expense.created_by;

          const totalPaid = expenseShares.reduce((sum, s) => s.is_paid ? sum + parseFloat(s.share_amount) : sum, 0);
          const progress = (totalPaid / expense.amount) * 100;
          const allSettled =
            expenseShares.length > 0 && expenseShares.every((s) => s.is_paid);

          return (
            <div key={expense.$id} className="group flex flex-col bg-white dark:bg-[#121212] border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden shadow-sm transition-all hover:shadow-md">
              {/* Header section */}
              <div className="p-5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-4 flex-1">
                  <div className="w-12 h-12 rounded-full bg-zinc-100 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700/50 flex items-center justify-center text-xl shadow-sm">
                    {expense.category === 'Rent' ? '🏠' : 
                     expense.category === 'Utilities' ? '⚡' : 
                     expense.category === 'Groceries' ? '🛒' : '🧾'}
                  </div>
                  <div className="flex flex-col">
                    <h4 className="font-semibold text-[var(--tx)] text-base tracking-tight">{expense.description}</h4>
                    <p className="text-xs text-[var(--tx3)] mt-0.5 flex items-center gap-1.5">
                      <span>Paid by <strong className="text-[var(--tx2)] font-medium">{isCreator ? 'You' : creator.name}</strong></span>
                      <span className="w-1 h-1 rounded-full bg-zinc-300 dark:bg-zinc-700"></span>
                      <span>{new Date(expense.$createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
                    </p>
                  </div>
                </div>
                
                <div className="text-right flex flex-col items-end">
                  <div className="font-bold text-lg text-[var(--tx)] tracking-tight">₹{expense.amount.toFixed(2)}</div>
                  <div className="flex items-center gap-1.5 mt-1">
                    <span className="text-[10px] uppercase tracking-wider font-semibold px-2 py-0.5 rounded text-zinc-500 bg-zinc-100 dark:bg-zinc-800 dark:text-zinc-400">
                      {expense.split_method.replace('_', ' ')}
                    </span>
                    {allSettled && (
                      <button
                        type="button"
                        onClick={() => handleDeleteExpense(expense.$id)}
                        disabled={deletingId === expense.$id}
                        className="text-xs font-semibold px-2.5 py-0.5 rounded-md border cursor-pointer transition-colors"
                        style={{
                          background: "var(--p-l)",
                          color: "var(--p)",
                          borderColor: "var(--p)",
                        }}
                        title="All shares settled — delete this expense"
                      >
                        {deletingId === expense.$id ? "Deleting..." : "🗑️ Delete"}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="w-full bg-zinc-100 dark:bg-zinc-800/50 h-1">
                <div 
                  className="h-full bg-zinc-900 dark:bg-zinc-100 transition-all duration-700 ease-out"
                  style={{ width: `${progress}%` }}
                />
              </div>

              {/* Shares Detail - styled as a subtle list */}
              <div className="bg-zinc-50/50 dark:bg-[#0a0a0a]/50 p-5 border-t border-zinc-100 dark:border-zinc-800/80 flex flex-col gap-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 mb-1">Split Details</p>
                
                {expenseShares.map(share => {
                  const member = getMember(share.user_id);
                  const isMe = share.user_id === user?.$id;
                  const canToggle = isCreator || isMe;
                  
                  return (
                    <div key={share.$id} className="flex justify-between items-center group/share">
                      <div className="flex items-center gap-3">
                        <div className="w-7 h-7 rounded-full bg-zinc-200 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 flex items-center justify-center text-[10px] font-bold text-zinc-600 dark:text-zinc-300">
                          {member.name.charAt(0).toUpperCase()}
                        </div>
                        <span className={clsx("text-sm font-medium", isMe ? "text-[var(--tx)]" : "text-[var(--tx2)]")}>
                          {isMe ? 'You' : member.name}
                        </span>
                      </div>
                      
                      <div className="flex items-center gap-4">
                        <span className="font-medium text-sm tracking-tight text-[var(--tx)]">₹{parseFloat(share.share_amount).toFixed(2)}</span>
                        
                        {canToggle ? (
                          <button
                            onClick={() => handleMarkPaid(share.$id, share.is_paid)}
                            disabled={updateStatusMutation.isPending}
                            className={clsx(
                              "text-xs px-3 py-1.5 rounded-md transition-all font-medium min-w-[70px] shadow-sm",
                              share.is_paid 
                                ? "bg-emerald-50 text-emerald-600 border border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-900/20 dark:text-emerald-400 dark:border-emerald-800/50 dark:hover:bg-emerald-900/40" 
                                : "bg-white text-zinc-700 border border-zinc-200 hover:bg-zinc-50 dark:bg-zinc-900 dark:text-zinc-300 dark:border-zinc-700 dark:hover:bg-zinc-800"
                            )}
                          >
                            {share.is_paid ? 'Paid ✓' : 'Settle'}
                          </button>
                        ) : (
                          <span className={clsx(
                            "text-xs px-3 py-1.5 rounded-md font-medium min-w-[70px] text-center border",
                            share.is_paid 
                              ? "bg-transparent border-transparent text-emerald-600 dark:text-emerald-500" 
                              : "bg-transparent border-transparent text-zinc-400 dark:text-zinc-500"
                          )}>
                            {share.is_paid ? 'Paid' : 'Unpaid'}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
