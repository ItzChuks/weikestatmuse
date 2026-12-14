/// <reference path="../pb_data/types.d.ts" />
// Weike Stat Muse — creates tournaments, teams, matches, goals.
// Public can read everything; only superusers (admin dashboard) can write.

migrate((app) => {
  const publicRead = { listRule: "", viewRule: "", createRule: null, updateRule: null, deleteRule: null };
  const stamps = [
    { type: "autodate", name: "created", onCreate: true, onUpdate: false },
    { type: "autodate", name: "updated", onCreate: true, onUpdate: true },
  ];

  const tournaments = new Collection({
    type: "base",
    name: "tournaments",
    ...publicRead,
    fields: [
      { type: "text", name: "name", required: true, max: 120 },
      { type: "text", name: "season", max: 40 },
      { type: "select", name: "group_legs", values: ["one", "two"], maxSelect: 1 },
      { type: "select", name: "knockout_legs", values: ["one", "two"], maxSelect: 1 },
      { type: "select", name: "final_legs", values: ["one", "two"], maxSelect: 1 },
      { type: "select", name: "knockout_draw", values: ["crossover", "random"], maxSelect: 1 },
      { type: "select", name: "status", values: ["setup", "group", "knockout", "finished"], maxSelect: 1 },
      { type: "bool", name: "active" },
      ...stamps,
    ],
  });
  app.save(tournaments);

  const teams = new Collection({
    type: "base",
    name: "teams",
    ...publicRead,
    fields: [
      { type: "relation", name: "tournament", collectionId: tournaments.id, maxSelect: 1, cascadeDelete: true, required: true },
      { type: "text", name: "name", required: true, max: 60 },
      { type: "text", name: "short", max: 4 },
      { type: "text", name: "color", max: 9 },
      { type: "file", name: "logo", maxSelect: 1, maxSize: 2097152, mimeTypes: ["image/png", "image/jpeg", "image/webp", "image/svg+xml", "image/gif"] },
      { type: "select", name: "group", values: ["A", "B"], maxSelect: 1 },
      { type: "number", name: "draw_order", onlyInt: true },
      ...stamps,
    ],
  });
  app.save(teams);

  const matches = new Collection({
    type: "base",
    name: "matches",
    ...publicRead,
    fields: [
      { type: "relation", name: "tournament", collectionId: tournaments.id, maxSelect: 1, cascadeDelete: true, required: true },
      { type: "select", name: "stage", values: ["group", "qf", "sf", "final"], maxSelect: 1, required: true },
      { type: "select", name: "group", values: ["A", "B"], maxSelect: 1 },
      { type: "number", name: "matchday", onlyInt: true },
      { type: "text", name: "tie", max: 10 },
      { type: "number", name: "leg", onlyInt: true },
      { type: "relation", name: "home", collectionId: teams.id, maxSelect: 1, cascadeDelete: true, required: true },
      { type: "relation", name: "away", collectionId: teams.id, maxSelect: 1, cascadeDelete: true, required: true },
      { type: "number", name: "home_goals", onlyInt: true, min: 0 },
      { type: "number", name: "away_goals", onlyInt: true, min: 0 },
      { type: "number", name: "home_pens", onlyInt: true, min: 0 },
      { type: "number", name: "away_pens", onlyInt: true, min: 0 },
      { type: "bool", name: "played" },
      { type: "date", name: "kickoff" },
      { type: "text", name: "venue", max: 80 },
      ...stamps,
    ],
  });
  app.save(matches);

  const goals = new Collection({
    type: "base",
    name: "goals",
    ...publicRead,
    fields: [
      { type: "relation", name: "tournament", collectionId: tournaments.id, maxSelect: 1, cascadeDelete: true, required: true },
      { type: "relation", name: "match", collectionId: matches.id, maxSelect: 1, cascadeDelete: true, required: true },
      // team the goal COUNTS for (for an own goal, that is the opponent of the scorer)
      { type: "relation", name: "team", collectionId: teams.id, maxSelect: 1, cascadeDelete: true, required: true },
      { type: "text", name: "player", required: true, max: 60 },
      { type: "number", name: "minute", onlyInt: true, min: 0, max: 130 },
      { type: "select", name: "kind", values: ["regular", "penalty", "own_goal"], maxSelect: 1 },
      ...stamps,
    ],
  });
  app.save(goals);
}, (app) => {
  for (const name of ["goals", "matches", "teams", "tournaments"]) {
    try { app.delete(app.findCollectionByNameOrId(name)); } catch (_) {}
  }
});
