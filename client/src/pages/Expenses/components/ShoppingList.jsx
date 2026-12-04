import { useState } from "react";
import toast from "react-hot-toast";
import {
  useCreateShoppingItem,
  useToggleShoppingItem,
  useDeleteShoppingItem,
} from "../../../hooks/useExpenses";
import { useExpenseStore } from "../../../store/useExpenseStore";

export default function ShoppingList({ roomId, items = [], onPrefillExpense }) {
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const createItem = useCreateShoppingItem(roomId);
  const toggleItem = useToggleShoppingItem(roomId);
  const deleteItem = useDeleteShoppingItem(roomId);
  const { setNewExpenseDescription, setNewExpenseCategory } = useExpenseStore();

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    try {
      await createItem.mutateAsync(title.trim());
      setTitle("");
      setShowForm(false);
    } catch {
      // handled by hook
    }
  };

  const handleBoughtAndSplit = (item) => {
    if (!item.isBought) {
      toggleItem.mutate({ itemId: item.id, isBought: true });
    }
    setNewExpenseCategory("Groceries");
    setNewExpenseDescription(item.title);
    toast.success(`"${item.title}" pre-filled in Split Expense!`);
    onPrefillExpense?.();
  };

  return (
    <div className="card fade-up">
      <div className="p-5 border-b border-[var(--bdr)] flex justify-between items-center">
        <div>
          <h3 className="font-semibold text-lg text-[var(--tx)]">Shared Shopping List</h3>
          <p className="text-xs text-[var(--tx3)]">Add items needed &amp; split when bought</p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="text-sm font-medium text-[var(--tx2)] hover:text-[var(--tx)] transition-colors"
        >
          {showForm ? "Cancel" : "+ Add"}
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleAdd} className="p-4 border-b border-[var(--bdr)] bg-[var(--sur2)] flex gap-2">
          <input
            type="text"
            className="inp py-2 text-sm flex-1"
            placeholder="e.g. Dish soap, Milk, Gas cylinder"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
          <button
            type="submit"
            disabled={createItem.isPending}
            className="btn btn-p text-xs py-2 px-3 whitespace-nowrap"
          >
            {createItem.isPending ? "..." : "Add"}
          </button>
        </form>
      )}

      <div className="p-4 flex flex-col gap-2">
        {items.length === 0 ? (
          <p className="text-xs text-[var(--tx3)] text-center py-4 m-0">
            No items on the list yet.
          </p>
        ) : (
          items.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between gap-2 p-2.5 rounded-xl border"
              style={{
                background: "var(--sur2)",
                borderColor: "var(--bdr)",
                opacity: item.isBought ? 0.65 : 1,
              }}
            >
              <label className="flex items-center gap-2.5 cursor-pointer flex-1 min-w-0">
                <input
                  type="checkbox"
                  checked={item.isBought}
                  onChange={() =>
                    toggleItem.mutate({ itemId: item.id, isBought: !item.isBought })
                  }
                  className="accent-[var(--p)] w-4 h-4 shrink-0"
                />
                <span
                  className={`text-sm truncate ${
                    item.isBought ? "line-through text-[var(--tx3)]" : "text-[var(--tx)]"
                  }`}
                >
                  {item.title}
                </span>
              </label>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleBoughtAndSplit(item)}
                  className="btn btn-o text-[11px] py-1 px-2"
                  title="Mark bought & pre-fill expense"
                >
                  💸 Split
                </button>
                <button
                  type="button"
                  onClick={() => deleteItem.mutate(item.id)}
                  className="border-0 bg-transparent text-xs cursor-pointer px-1"
                  style={{ color: "var(--tx3)" }}
                  title="Remove item"
                >
                  ✕
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
