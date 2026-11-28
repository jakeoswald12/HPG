export default function NotStaff({ email }: { email: string }) {
  return (
    <div className="mx-auto max-w-lg p-6">
      <div className="card space-y-2">
        <h1 className="h1">Almost there</h1>
        <p>You&apos;re signed in as <b>{email}</b>, but this email hasn&apos;t been given access yet.</p>
        <p className="text-neutral-600">Ask Jake or Brian to add you under Admin → People with access.</p>
      </div>
    </div>
  );
}
