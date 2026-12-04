import { useState } from "react";
import toast from "react-hot-toast";
import { useUpdateRoomNotice } from "../../../hooks/useExpenses";

export default function FlatNoticeboard({ roomId, noticeBoard }) {
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({
    wifiName: noticeBoard?.wifiName || "",
    wifiPass: noticeBoard?.wifiPass || "",
    landlordName: noticeBoard?.landlordName || "",
    landlordPhone: noticeBoard?.landlordPhone || "",
    pinnedNote: noticeBoard?.pinnedNote || "",
  });

  const updateNotice = useUpdateRoomNotice(roomId);

  const openEdit = () => {
    setForm({
      wifiName: noticeBoard?.wifiName || "",
      wifiPass: noticeBoard?.wifiPass || "",
      landlordName: noticeBoard?.landlordName || "",
      landlordPhone: noticeBoard?.landlordPhone || "",
      pinnedNote: noticeBoard?.pinnedNote || "",
    });
    setEditing(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      await updateNotice.mutateAsync(form);
      setEditing(false);
    } catch {
      // handled by hook
    }
  };

  const hasInfo =
    noticeBoard?.wifiName ||
    noticeBoard?.wifiPass ||
    noticeBoard?.landlordName ||
    noticeBoard?.landlordPhone ||
    noticeBoard?.pinnedNote;

  return (
    <div className="card fade-up">
      <div className="p-5 border-b border-[var(--bdr)] flex justify-between items-center">
        <div>
          <h3 className="font-semibold text-lg text-[var(--tx)]">Flat Noticeboard</h3>
          <p className="text-xs text-[var(--tx3)]">Pinned Wi-Fi, landlord &amp; house notes</p>
        </div>
        <button
          type="button"
          onClick={() => (editing ? setEditing(false) : openEdit())}
          className="text-sm font-medium text-[var(--tx2)] hover:text-[var(--tx)] transition-colors"
        >
          {editing ? "Cancel" : hasInfo ? "Edit" : "+ Setup"}
        </button>
      </div>

      {editing ? (
        <form onSubmit={handleSave} className="p-4 flex flex-col gap-3 bg-[var(--sur2)]">
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              className="inp py-2 text-xs"
              placeholder="Wi-Fi Name"
              value={form.wifiName}
              onChange={(e) => setForm((f) => ({ ...f, wifiName: e.target.value }))}
            />
            <input
              type="text"
              className="inp py-2 text-xs"
              placeholder="Wi-Fi Password"
              value={form.wifiPass}
              onChange={(e) => setForm((f) => ({ ...f, wifiPass: e.target.value }))}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              className="inp py-2 text-xs"
              placeholder="Landlord Name"
              value={form.landlordName}
              onChange={(e) => setForm((f) => ({ ...f, landlordName: e.target.value }))}
            />
            <input
              type="text"
              className="inp py-2 text-xs"
              placeholder="Landlord Phone"
              value={form.landlordPhone}
              onChange={(e) => setForm((f) => ({ ...f, landlordPhone: e.target.value }))}
            />
          </div>
          <textarea
            rows={2}
            className="inp py-2 text-xs"
            placeholder="Pinned flat note (e.g. Garbage pickup 8 AM, Maid arrives 9 AM)"
            value={form.pinnedNote}
            onChange={(e) => setForm((f) => ({ ...f, pinnedNote: e.target.value }))}
          />
          <button
            type="submit"
            disabled={updateNotice.isPending}
            className="btn btn-p text-xs py-2"
          >
            {updateNotice.isPending ? "Saving..." : "Save Flat Info"}
          </button>
        </form>
      ) : !hasInfo ? (
        <div className="p-5 text-center">
          <p className="text-xs text-[var(--tx3)] m-0 mb-3">
            Pin Wi-Fi password, landlord contact, and house timings here for quick access.
          </p>
          <button type="button" onClick={openEdit} className="btn btn-o text-xs py-1.5 px-3">
            + Add Flat Info
          </button>
        </div>
      ) : (
        <div className="p-4 flex flex-col gap-2.5 text-xs">
          {(noticeBoard.wifiName || noticeBoard.wifiPass) && (
            <div className="p-3 rounded-xl flex items-center justify-between gap-2" style={{ background: "var(--sur2)" }}>
              <div className="min-w-0">
                <div className="font-semibold text-[var(--tx)]">📶 {noticeBoard.wifiName || "Wi-Fi"}</div>
                {noticeBoard.wifiPass && (
                  <div className="text-[var(--tx2)] truncate">Pass: {noticeBoard.wifiPass}</div>
                )}
              </div>
              {noticeBoard.wifiPass && (
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(noticeBoard.wifiPass);
                    toast.success("Wi-Fi password copied!");
                  }}
                  className="btn btn-o text-[11px] py-1 px-2.5 shrink-0"
                >
                  Copy
                </button>
              )}
            </div>
          )}

          {(noticeBoard.landlordName || noticeBoard.landlordPhone) && (
            <div className="p-3 rounded-xl flex items-center justify-between gap-2" style={{ background: "var(--sur2)" }}>
              <div className="min-w-0">
                <div className="font-semibold text-[var(--tx)]">🏠 {noticeBoard.landlordName || "Landlord"}</div>
                {noticeBoard.landlordPhone && (
                  <div className="text-[var(--tx2)]">{noticeBoard.landlordPhone}</div>
                )}
              </div>
              {noticeBoard.landlordPhone && (
                <a
                  href={`tel:${noticeBoard.landlordPhone}`}
                  className="btn btn-o text-[11px] py-1 px-2.5 no-underline shrink-0"
                >
                  Call
                </a>
              )}
            </div>
          )}

          {noticeBoard.pinnedNote && (
            <div className="p-3 rounded-xl border" style={{ background: "var(--p-l)", borderColor: "var(--bdr)", color: "var(--tx)" }}>
              <div className="font-semibold mb-0.5" style={{ color: "var(--p)" }}>📌 Pinned Note</div>
              <div className="whitespace-pre-wrap leading-relaxed">{noticeBoard.pinnedNote}</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
