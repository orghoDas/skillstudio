"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <div className="shell message-page"><h1>This page is temporarily unavailable</h1><p>Please try loading this page again.</p><button className="secondary-button" onClick={reset}>Try again</button></div>;
}
