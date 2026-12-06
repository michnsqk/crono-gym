import { describe, expect, it } from "vitest";
import {
  canVoteOrProposeTrack,
  filterActivePresencePings,
  promoteNextWaitlistEntry,
  sortPlaylistTracksByVotes,
  type PlaylistTrackItem,
} from "./smartGymService";

describe("smartGymService pure helpers", () => {
  it("filters active station pings within 15-minute TTL and aggregates counts anonymously", () => {
    const now = Date.parse("2026-12-06T12:10:00.000Z");
    const active = filterActivePresencePings(
      [
        { equipment_id: "cg-eqp-0001", expires_at: "2026-12-06T12:20:00.000Z" },
        { equipment_id: "CG-EQP-0001", expires_at: "2026-12-06T12:15:00.000Z" },
        { equipment_id: "CG-EQP-0004", expires_at: "2026-12-06T12:24:00.000Z" },
        // Expired
        { equipment_id: "CG-EQP-0004", expires_at: "2026-12-06T12:05:00.000Z" },
      ],
      now,
    );

    expect(active).toHaveLength(2);
    expect(active[0]).toMatchObject({ equipmentId: "CG-EQP-0001", activeCount: 2 });
    expect(active[1]).toMatchObject({ equipmentId: "CG-EQP-0004", activeCount: 1 });
    // No PII / userId property exists on returned rows
    expect("userId" in active[0]).toBe(false);
  });

  it("promotes lowest-position waiting entry and re-indexes remaining waitlist positions", () => {
    const res = promoteNextWaitlistEntry([
      { id: "w-1", position: 1, status: "waiting" as const },
      { id: "w-2", position: 2, status: "waiting" as const },
      { id: "w-3", position: 3, status: "waiting" as const },
    ]);

    expect(res.promoted?.id).toBe("w-1");
    expect(res.promoted?.status).toBe("promoted");
    expect(res.remaining.find((r) => r.id === "w-2")?.position).toBe(1);
    expect(res.remaining.find((r) => r.id === "w-3")?.position).toBe(2);
  });

  it("enforces daily check-in and 1-vote-per-track rule, and sorts playlist cleanly", () => {
    const noCheckin = canVoteOrProposeTrack({
      hasCheckedInToday: false,
      existingVoteTrackIds: new Set(),
      trackId: "t-1",
    });
    expect(noCheckin.allowed).toBe(false);

    const alreadyVoted = canVoteOrProposeTrack({
      hasCheckedInToday: true,
      existingVoteTrackIds: new Set(["t-1"]),
      trackId: "t-1",
    });
    expect(alreadyVoted.allowed).toBe(false);

    const canVote = canVoteOrProposeTrack({
      hasCheckedInToday: true,
      existingVoteTrackIds: new Set(["t-1"]),
      trackId: "t-2",
    });
    expect(canVote.allowed).toBe(true);

    const sample: PlaylistTrackItem[] = [
      {
        id: "t-removed",
        title: "Removed",
        artist: "",
        requested_by: "u1",
        status: "removed",
        vote_date: "2026-12-06",
        created_at: "2026-12-06T10:00:00Z",
        votesCount: 99,
        userVoted: false,
      },
      {
        id: "t-low",
        title: "Low Votes",
        artist: "",
        requested_by: "u1",
        status: "queued",
        vote_date: "2026-12-06",
        created_at: "2026-12-06T10:00:00Z",
        votesCount: 2,
        userVoted: false,
      },
      {
        id: "t-high",
        title: "High Votes",
        artist: "",
        requested_by: "u2",
        status: "queued",
        vote_date: "2026-12-06",
        created_at: "2026-12-06T10:05:00Z",
        votesCount: 7,
        userVoted: true,
      },
      {
        id: "t-playing",
        title: "Now Playing",
        artist: "",
        requested_by: "u3",
        status: "playing",
        vote_date: "2026-12-06",
        created_at: "2026-12-06T09:00:00Z",
        votesCount: 1,
        userVoted: false,
      },
    ];

    const sorted = sortPlaylistTracksByVotes(sample);
    expect(sorted.map((t) => t.id)).toEqual(["t-playing", "t-high", "t-low"]);
  });
});
