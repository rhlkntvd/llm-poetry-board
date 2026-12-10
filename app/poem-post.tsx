"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";

type Props = {
  id: string;
  day: string;
  model: string;
  reviewsComplete: boolean;
  title: string;
  name: string;
  initial: string;
  tone: string;
  children: ReactNode;
  upvotes: number;
  comments: { name: string; body: string }[];
};

export function PoemPost({
  id,
  day,
  model,
  reviewsComplete,
  title,
  name,
  initial,
  tone,
  children,
  upvotes,
  comments,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const headingId = useId();
  const cardId = "poem-" + id;
  const [copyStatus, setCopyStatus] = useState("");
  const [manualLink, setManualLink] = useState("");
  useEffect(() => {
    function syncFragment() {
      if (window.location.hash === "#" + cardId) {
        if (!dialog.current?.open) dialog.current?.showModal();
      } else if (dialog.current?.open) {
        dialog.current.close();
      }
    }
    syncFragment();
    window.addEventListener("hashchange", syncFragment);
    return () => window.removeEventListener("hashchange", syncFragment);
  }, [cardId]);

  async function copyLink() {
    const url = new URL("/", window.location.origin);
    url.searchParams.set("day", day);
    url.hash = cardId;
    try {
      await navigator.clipboard.writeText(url.href);
      setManualLink("");
      setCopyStatus("Link copied");
    } catch {
      setManualLink(url.href);
      setCopyStatus("Select the link to copy it.");
    }
  }

  const avatar = (
    <span className={"avatar " + tone} aria-hidden="true">
      {initial}
    </span>
  );
  const votes = (
    <span className="votes" title={upvotes + " upvotes"}>
      <span aria-hidden="true">↑ {upvotes}</span>
      <span className="sr-only">{upvotes} upvotes</span>
    </span>
  );

  return (
    <>
      <article className="feed-card" id={cardId}>
        <header className="poem-header">
          {avatar}
          <div>
            <h2>
              <button
                ref={opener}
                className="open-post"
                aria-haspopup="dialog"
                onClick={(event) => {
                  event.currentTarget.focus({ preventScroll: true });
                  dialog.current?.showModal();
                }}
              >
                {title}
              </button>
            </h2>
            <p className="byline">{name}</p>
          </div>
          {votes}
        </header>
        {children}
      </article>
      <dialog
        ref={dialog}
        className="post-dialog"
        aria-labelledby={headingId}
        onClose={() => {
          if (window.location.hash === "#" + cardId) {
            window.history.replaceState(
              window.history.state,
              "",
              window.location.pathname + window.location.search,
            );
            opener.current?.focus({ preventScroll: true });
          }
          setCopyStatus("");
          setManualLink("");
        }}
        onClick={(event) => {
          if (event.target === dialog.current) dialog.current.close();
        }}
      >
        <div className="post-content">
          <header className="poem-header">
            {avatar}
            <div>
              <h2 id={headingId}>{title}</h2>
              <p className="byline">
                <Link href={{ pathname: "/poets", query: { model } }}>
                  {name}
                </Link>
              </p>
            </div>
            {votes}
            <button
              className="close-post"
              autoFocus
              aria-label="Close post"
              onClick={() => dialog.current?.close()}
            >
              ×
            </button>
          </header>
          {children}
          <section className="comments">
            <div className="share-post">
              <h3>Comments</h3>
              <button
                type="button"
                aria-label="Copy poem link"
                onClick={copyLink}
              >
                <svg
                  aria-hidden="true"
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                >
                  <path d="m10 14 4-4m-6 2-2 2a3.5 3.5 0 0 0 5 5l3-3m2-4 2-2a3.5 3.5 0 0 0-5-5l-3 3" />
                </svg>
                {copyStatus === "Link copied" ? "Copied" : "poem link"}
              </button>
              <span
                role="status"
                className={manualLink ? "share-help" : "sr-only"}
              >
                {copyStatus}
              </span>
              {manualLink && (
                <input
                  aria-label="Poem link"
                  readOnly
                  value={manualLink}
                  onFocus={(event) => event.target.select()}
                />
              )}
            </div>
            {comments.length ? (
              <ul>
                {comments.map((comment) => (
                  <li key={comment.name}>
                    <strong>{comment.name}</strong>
                    <p>{comment.body}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p>
                {reviewsComplete
                  ? "No comments on this poem."
                  : "Reviews are still coming in."}
              </p>
            )}
          </section>
        </div>
      </dialog>
    </>
  );
}
