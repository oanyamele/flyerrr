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

import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { FollowProvider } from "@/contexts/FollowContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { RepositoryProvider } from "@/repositories/RepositoryProvider";
import AttendanceHistory from "@/pages/AttendanceHistory";
import AttendanceReports from "@/pages/AttendanceReports";
import Profile from "@/pages/Profile";
import RewardsPerks from "@/pages/RewardsPerks";

const { apiRequest: request } = httpMocks;

const student = { isLoggedIn: true, userId: "s1", userName: "Maya Student", email: "maya@bison.howard.edu", role: "student" };
const officer = { isLoggedIn: true, userId: "o1", userName: "Olu Officer", email: "olu@howard.edu", role: "org_officer" };
const record = (over: Record<string, unknown>) => ({
  id: "a1", eventId: "e1", eventTitle: "Hack Night", orgId: "org1", orgName: "ACM",
  attendeeId: "s1", attendeeName: "Maya Student", attendeeEmail: "maya@bison.howard.edu",
  checkedInAt: "2030-01-08T15:00:00.000Z", pointsAwarded: 10, ...over,
});
const myRecords = [
  record({ id: "a2", eventId: "e2", eventTitle: "Career Fair", orgName: "Career Center", pointsAwarded: 25, checkedInAt: "2030-01-15T15:00:00.000Z" }),
  record({}),
];
const events = [{ id: "e1", category: "tech" }, { id: "e2", category: "career" }];

const serve = (session: object, routes: Record<string, unknown>) =>
  request.mockImplementation(async (path: string) => {
    if (path === "/auth/session") return session;
    if (path in routes) return routes[path];
    throw new Error(`Unexpected request ${path}`);
  });

const renderPage = (page: ReactNode) => render(
  <QueryClientProvider client={new QueryClient()}>
    <MemoryRouter>
      <ThemeProvider>
        <AuthProvider>
          <RepositoryProvider>
            <FollowProvider>{page}</FollowProvider>
          </RepositoryProvider>
        </AuthProvider>
      </ThemeProvider>
    </MemoryRouter>
  </QueryClientProvider>,
);

// Every page here must show the server's check-ins, which the browser's own store knows nothing about.
describe("attendance screens in server mode", () => {
  beforeEach(() => {
    localStorage.clear();
    request.mockReset();
  });

  it("History lists the student's check-ins from the server with their points", async () => {
    serve(student, { "/me/attendance": myRecords });
    renderPage(<AttendanceHistory />);
    expect(await screen.findByText("2 events attended")).toBeInTheDocument();
    expect(screen.getByText("Career Fair")).toBeInTheDocument();
    expect(screen.getByText("+25 pts")).toBeInTheDocument();
    expect(screen.getByText("+10 pts")).toBeInTheDocument();
    expect(request).toHaveBeenCalledWith("/me/attendance");
  });

  it("Rewards totals the points the server awarded", async () => {
    serve(student, { "/me/attendance": myRecords, "/events": events });
    renderPage(<RewardsPerks />);
    expect(await screen.findByText("35")).toBeInTheDocument();
    expect(screen.getByText("Total Points Earned")).toBeInTheDocument();
  });

  it("Profile shows real totals instead of placeholder numbers", async () => {
    serve(student, { "/me/attendance": myRecords, "/events": events });
    renderPage(<Profile />);
    const points = (await screen.findByText("Points Earned")).parentElement!;
    expect(await within(points).findByText("35")).toBeInTheDocument();
    expect(within(screen.getByText("Events Attended").parentElement!).getByText("2")).toBeInTheDocument();
    expect(within(screen.getByText("Streak").parentElement!).getByText("2")).toBeInTheDocument();
    expect(screen.queryByText("450")).not.toBeInTheDocument();
  });

  it("Attendance Reports summarizes check-ins at events the officer manages", async () => {
    serve(officer, { "/attendance": [
      record({ id: "a3", attendeeId: "s2", attendeeName: "Jordan", pointsAwarded: 20 }),
      record({}),
    ] });
    renderPage(<AttendanceReports />);
    const total = (await screen.findByText("Total check-ins")).parentElement!;
    expect(within(total).getByText("2")).toBeInTheDocument();
    expect(within(screen.getByText("Events reported").parentElement!).getByText("1")).toBeInTheDocument();
    expect(screen.getByText("Hack Night")).toBeInTheDocument();
    expect(within(screen.getByText("Avg points").parentElement!).getByText("15")).toBeInTheDocument();
  });

  it("Attendance Reports says so when no one has checked in", async () => {
    serve(officer, { "/attendance": [] });
    renderPage(<AttendanceReports />);
    expect(await screen.findByText("No check-ins yet.")).toBeInTheDocument();
  });
});
