import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { api } from "./api";
import { ArrowLeftIcon, Button, Logo } from "./ui";

const MAX = 500;

/** The guest-facing page: the one place that uses the dark hero. */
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
    <div className="min-h-dvh bg-white">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5 sm:px-6">
        <span className="flex items-center gap-2.5">
          <Logo />
          <span className="text-lg font-semibold text-gray-900">The Linden</span>
        </span>
        <a
          href="/"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          Staff board
        </a>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-10 sm:px-6">
        <section className="relative overflow-hidden rounded-[2rem] bg-gray-950 px-5 py-10 sm:px-10 sm:py-14">
          <div className="aurora" aria-hidden>
            <div className="orb orb-a" />
            <div className="orb orb-b" />
            <div className="orb orb-c" />
            <div className="grid" />
          </div>

          <div className="relative mx-auto max-w-xl">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gray-400">Guest services</p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight text-white text-balance md:text-4xl">
              How can we help, <span className="font-editorial font-normal italic">today</span>?
            </h1>

            {send.isSuccess ? (
              <div className="mt-8 rounded-2xl bg-white p-5 sm:p-6" role="status">
                <p className="text-lg text-gray-900">Thank you. We've got your message.</p>
                <p className="mt-2 text-sm leading-relaxed text-gray-600">
                  {send.data.status === "processed"
                    ? `Housekeeping has your request${send.data.room_hint ? ` for room ${send.data.room_hint}` : ""}.`
                    : "A member of our team will read it shortly."}
                </p>
                <Button variant="secondary" className="mt-5" onClick={startOver}>
                  Send another request
                </Button>
              </div>
            ) : (
              <form onSubmit={submit} className="mt-8 grid gap-4 rounded-2xl bg-white p-5 sm:p-6">
                <label className="block">
                  <span className="text-sm font-medium text-gray-900">Room number</span>
                  <input
                    value={room}
                    onChange={(e) => setRoom(e.target.value)}
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={10}
                    placeholder="e.g. 101"
                    className="mt-1.5 min-h-11 w-full rounded-xl border border-gray-200 px-3 text-base text-gray-900 placeholder:text-gray-400 sm:w-40"
                  />
                </label>
                <label className="block">
                  <span className="text-sm font-medium text-gray-900">Your request</span>
                  <textarea
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    maxLength={MAX}
                    rows={4}
                    required
                    placeholder="Extra towels please, and skip cleaning today."
                    className="mt-1.5 w-full resize-y rounded-xl border border-gray-200 px-3 py-2.5 text-base leading-relaxed text-gray-900 placeholder:text-gray-400"
                  />
                  <span className="mt-1 block text-right text-xs font-medium text-gray-500">
                    {text.length} / {MAX}
                  </span>
                </label>
                {send.isError && (
                  <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                    {send.error.message}
                  </p>
                )}
                <Button type="submit" pending={send.isPending} disabled={!text.trim()} className="justify-self-start">
                  Send request
                </Button>
              </form>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
