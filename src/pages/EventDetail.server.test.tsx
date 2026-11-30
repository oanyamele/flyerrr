import { beforeEach, describe, expect, it, vi } from "vitest";

const httpMocks = vi.hoisted(() => {
  class ApiError extends Error {
    status: number;
    body: Record<string, unknown>;
    constructor(message: string, status: number, body: Record<string, unknown> = {}) {
      super(message);
      this.status = status;
      this.body = body;
    }
  }
  return { apiRequest: vi.fn(), ApiError, useHttpBackend: true as const };
});

vi.mock("@/services/httpApi", () => httpMocks);

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { FollowProvider } from "@/contexts/FollowContext";
import EventDetail from "@/pages/EventDetail";

const { apiRequest: request, ApiError } = httpMocks;

const student = { isLoggedIn: true, userId: "s1", userName: "Maya", email: "maya@bison.howard.edu", role: "student" };
const event = {
  id: "e1", title: "Hack Night", description: "Build something.", image: "/hack.png",
  date: "Dec 4", time: "6:00 PM", location: "Blackburn Center", category: "Tech", tags: ["Tech"],
  attendees: 0, capacity: 50, likes: 0, friendsGoing: [], createdAt: "2030-01-01T00:00:00.000Z",
  org: { id: "o1", name: "ACM", avatar: "AC", verified: true, followerCount: 0 },
};

const renderEvent = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={["/event/e1"]}>
      <AuthProvider>
        <FollowProvider>
          <Routes><Route path="/event/:id" element={<EventDetail />} /></Routes>
        </FollowProvider>
      </AuthProvider>
    </MemoryRouter>
  </QueryClientProvider>,
);

const openQr = async () => {
  fireEvent.click(await screen.findByRole("button", { name: "RSVP - I'm in!" }));
  fireEvent.click(await screen.findByRole("button", { name: /Show QR Backup Check-In/ }));
};

describe("event page check-in QR in server mode", () => {
  beforeEach(() => {
    localStorage.clear();
    request.mockReset();
  });

  it("shows a code issued by the server, not one made in the browser", async () => {
    request.mockImplementation(async (path: string, init?: { method?: string }) => {
      if (path === "/auth/session") return student;
      if (path === "/events/e1") return event;
      if (path.startsWith("/bookmarks")) return [];
      if (path === "/events/e1/check-in-tokens" && init?.method === "POST") {
        return { token: "server.signed.code", expiresAt: new Date(Date.now() + 120_000).toISOString() };
      }
      throw new Error(`Unexpected request ${path}`);
    });
    renderEvent();
    await openQr();

    expect(await screen.findByText("server.signed.code")).toBeInTheDocument();
    expect(request).toHaveBeenCalledWith("/events/e1/check-in-tokens", { method: "POST" });
    // The browser-only token store is not used in server mode.
    expect(localStorage.getItem("flyer_checkin_tokens_v1")).toBeNull();
  });

  it("explains why when the server refuses to issue a code", async () => {
    request.mockImplementation(async (path: string) => {
      if (path === "/auth/session") return student;
      if (path === "/events/e1") return event;
      if (path.startsWith("/bookmarks")) return [];
      if (path === "/events/e1/check-in-tokens") throw new ApiError("Check-in is closed for this event.", 409);
      throw new Error(`Unexpected request ${path}`);
    });
    renderEvent();
    await openQr();

    expect(await screen.findByRole("alert")).toHaveTextContent("Check-in is closed for this event.");
  });
});
