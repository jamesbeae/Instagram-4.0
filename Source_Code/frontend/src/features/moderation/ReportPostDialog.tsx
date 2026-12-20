import { useEffect, useId, useRef, useState } from "react";
import usePrivateHttp from "../../hooks/usePrivateHttp";
import { useUnsavedChanges } from "../../shared/UnsavedChanges";
import Button from "../../shared/UI/Button/Button";
import Card from "../../shared/UI/Card";
import SelectField from "../../shared/UI/SelectField";
import { reportReasons } from "../../utils/reportReasons";
import { retryKey } from "../../utils/requestId";

const reasonOptions = [{ value: "", label: "Choose a reason", disabled: true }, ...reportReasons];

type ReportPostDialogProps = {
    postId?: string;
    targetUserId?: string;
    subject: string;
    onClose: () => void;
    onSubmitted: (duplicate?: boolean) => void;
};

export default function ReportPostDialog({ postId, targetUserId, subject, onClose, onSubmitted }: ReportPostDialogProps) {
    const http = usePrivateHttp();
    const dialog = useRef<HTMLDialogElement>(null);
    const titleId = useId();
    const [reason, setReason] = useState("");
    const [description, setDescription] = useState("");
    const [sending, setSending] = useState(false);
    const [error, setError] = useState("");
    const requestKey = useRef(retryKey());
    const { requestExit, markSaved } = useUnsavedChanges(reason !== "" || description !== "", onClose);

    useEffect(() => {
        const modal = dialog.current;
        modal?.showModal();
        return () => modal?.close();
    }, []);

    function close() {
        if (!sending) requestExit(onClose);
    }

    async function submit() {
        if (sending || !reason) return;
        setSending(true);
        setError("");
        try {
            const payload = { ...(postId ? { postId } : { targetUserId }), reason, description: description.trim() };
            const response = await http.post("/reports", { ...payload, requestId: requestKey.current.for(payload) });
            markSaved();
            onSubmitted(Boolean(response.data.duplicate));
            onClose();
        } catch {
            setError("Unable to submit report");
        } finally {
            setSending(false);
        }
    }

    return (
        <dialog ref={dialog} aria-labelledby={titleId} className="w-11/12 max-w-md bg-transparent p-0 text-foreground backdrop:bg-black/75"
            onCancel={event => { event.preventDefault(); close(); }}
            onClick={event => { if (event.target === event.currentTarget) close(); }}>
            <Card className="p-5">
                <form className="grid gap-4" onSubmit={event => { event.preventDefault(); void submit(); }}>
                    <h2 className="text-xl font-semibold" id={titleId}>Report a violation</h2>
                    <div className="grid gap-4">
                        <section className="grid gap-2 text-sm" aria-label="Reported item">
                            <h3 className="font-semibold">{targetUserId ? "Reported account" : "Reported post"}</h3>
                            <p className="line-clamp-2 break-words rounded-xl border border-lightSecondDark p-3">{subject}</p>
                        </section>
                        <SelectField label="Reason" autoFocus required value={reason} options={reasonOptions} disabled={sending} onChange={setReason} />
                        <label className="grid gap-2 text-sm">
                            Additional details (optional)
                            <textarea className="w-full rounded-xl border border-lightSecondDark bg-dark p-3" rows={4}
                                value={description} maxLength={2000} disabled={sending}
                                onChange={event => setDescription(event.target.value)} />
                        </label>
                        {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
                    </div>
                    <div className="flex justify-end gap-3">
                            <Button disabled={sending} className="rounded-xl bg-lightSecondDark px-4 py-2" onClick={close}>Cancel</Button>
                            <Button variant="primary" type="submit" className="rounded-xl px-4 py-2 font-semibold" disabled={sending || !reason}>
                                {sending ? "Sending…" : "Submit report"}
                            </Button>
                    </div>
                </form>
            </Card>
        </dialog>
    );
}
