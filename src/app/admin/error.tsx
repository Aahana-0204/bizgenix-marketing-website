"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="admin-login">
      <div className="admin-card">
        <h1>Admin workspace unavailable</h1>
        <p>Check the MongoDB connection and admin configuration, then retry.</p>
        <button className="button" onClick={reset}>
          Retry
        </button>
        <a href="/admin/login">Back to sign in</a>
      </div>
    </main>
  );
}
