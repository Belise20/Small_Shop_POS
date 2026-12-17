import { AlertCircle, LoaderCircle, PackageOpen } from "lucide-react";

export function LoadingState({ label = "Loading…" }: { label?: string }) {
  return <div className="state"><LoaderCircle size={23} className="spin" /><p style={{ marginTop: 12 }}>{label}</p></div>;
}

export function EmptyState({ title, message }: { title: string; message: string }) {
  return <div className="state"><PackageOpen size={24} /><h2>{title}</h2><p>{message}</p></div>;
}

export function ErrorState({ message, retry }: { message: string; retry?: () => void }) {
  return <div className="state"><AlertCircle size={24} color="#b34139" /><h2>Couldn’t load this</h2><p>{message}</p>{retry && <button className="button secondary" style={{ marginTop: 16 }} onClick={retry}>Try again</button>}</div>;
}
