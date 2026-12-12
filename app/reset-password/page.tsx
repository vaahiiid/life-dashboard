import { KeyRound } from "lucide-react";
import { NewPasswordForm } from "./form";

export default function ResetPasswordPage() {
  return (
    <div className="flex min-h-[70dvh] items-center justify-center">
      <div className="w-full max-w-sm rounded-2xl border bg-card p-6 shadow-sm">
        <span className="mb-4 flex size-11 items-center justify-center rounded-full bg-secondary text-primary"><KeyRound className="size-5" /></span>
        <h1 className="mb-1 text-xl">Set a new password</h1>
        <p className="mb-5 text-muted-foreground">Choose a password you don&apos;t use anywhere else.</p>
        <NewPasswordForm after="/" />
      </div>
    </div>
  );
}
