import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { api } from "./api";
import { ArrowLeftIcon, Button, HOTEL, Logo, TextLink } from "./ui";

const MAX = 500;

/** The guest-facing page, written as a note on the hotel's own stationery. */
export function GuestPage() {
  const [room, setRoom] = useState("");
  const [text, setText] = useState("");
  const send = useMutation({ mutationFn: () => api.sendGuestRequest(text.trim(), room.trim()) });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim()) send.mutate();
  };
  const startOver = () => {
    setText("");
    send.reset();
  };

  return (
    <div className="min-h-dvh px-4 pb-12 pt-4 sm:px-6">
      <div className="mx-auto flex max-w-xl justify-end">
        <TextLink href="/">
          <ArrowLeftIcon className="h-4 w-4" />
          Staff board
        </TextLink>
      </div>

      <main className="mx-auto mt-2 max-w-xl">
        <article className="rounded-sm border border-line bg-card px-6 py-9 shadow-sm sm:px-12 sm:py-12">
          {/* Letterhead */}
          <div className="flex flex-col items-center text-center">
            <Logo className="h-9 w-9" />
            <p className="mt-3 font-serif text-2xl text-ink">{HOTEL}</p>
            <p className="mt-0.5 text-[0.65rem] font-semibold uppercase tracking-[0.3em] text-ink-muted">
              Guest services
            </p>
            <div className="rule-double mt-5 w-16" aria-hidden />
          </div>

          <h1 className="mt-8 font-serif text-4xl leading-tight text-ink text-balance">
            How can we help, <span className="italic">today</span>?
          </h1>

          {send.isSuccess ? (
            <div className="mt-6" role="status">
              <p className="font-serif text-2xl italic text-ink">Thank you. We've got your note.</p>
              <p className="mt-2 text-sm leading-relaxed text-ink-soft">
                A member of our team will read it shortly.
              </p>
              <Button variant="secondary" className="mt-6" onClick={startOver}>
                Write another note
              </Button>
            </div>
          ) : (
            <form onSubmit={submit} className="mt-3">
              <p className="text-sm leading-relaxed text-ink-soft">
                Write to us as you would to the front desk. A person reads every note.
              </p>

              <label className="mt-6 block">
                <span className="sr-only">Your request</span>
                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  maxLength={MAX}
                  rows={5}
                  required
                  placeholder="Extra towels please, and skip cleaning today."
                  className="lined block w-full resize-none border-0 bg-transparent p-0 font-serif text-lg text-ink placeholder:italic placeholder:text-ink-faint focus:outline-none focus:ring-0"
                />
              </label>

              {/* The sign-off doubles as the room field. */}
              <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
                <label className="flex items-baseline gap-2 font-serif text-lg italic text-ink-soft">
                  From room
                  <input
                    value={room}
                    onChange={(e) => setRoom(e.target.value)}
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={10}
                    placeholder="101"
                    className="min-h-11 w-24 border-0 border-b border-ink-muted bg-transparent px-1 text-center font-serif text-xl not-italic text-ink placeholder:text-ink-faint focus:border-ink focus:outline-none focus:ring-0"
                  />
                </label>
                <span className="text-xs text-ink-muted">
                  {text.length} / {MAX}
                </span>
              </div>

              {send.isError && (
                <p
                  role="alert"
                  className="mt-5 rounded-xl border border-alert-line bg-alert-tint px-4 py-3 text-sm text-alert-text"
                >
                  {send.error.message}
                </p>
              )}

              <Button type="submit" pending={send.isPending} disabled={!text.trim()} className="mt-7 w-full sm:w-auto">
                Send note
              </Button>
            </form>
          )}
        </article>
      </main>
    </div>
  );
}
