/** Starting points for the kinds of diagram the site draws. Each one is valid as it stands. */
export const diagramTemplates = [
  ["Flowchart", "flowchart LR\n  A[Browser] --> B{Cached?}\n  B -->|yes| C[Return the page]\n  B -->|no| D[(Database)]"],
  ["Sequence", "sequenceDiagram\n  participant C as Client\n  participant S as Server\n  C->>S: GET /page\n  S-->>C: 200 OK"],
  ["Architecture", "architecture-beta\n  group api(cloud)[API]\n  service db(database)[Database] in api\n  service server(server)[Server] in api\n  db:L -- R:server"],
  ["Database", "erDiagram\n  AUTHOR ||--o{ ARTICLE : writes\n  ARTICLE {\n    string title\n  }"],
  ["Class", "classDiagram\n  class Article {\n    +String title\n    +publish()\n  }\n  Article <|-- Draft"],
  ["State", "stateDiagram-v2\n  [*] --> Draft\n  Draft --> Published\n  Published --> [*]"],
  ["Git graph", "gitGraph\n  commit\n  branch feature\n  commit\n  checkout main\n  merge feature"],
  ["Mind map", "mindmap\n  root((Caching))\n    Eviction\n    Placement"],
  ["Timeline", "timeline\n  title History\n  1991 : The web\n  1995 : JavaScript"],
  ["Gantt chart", "gantt\n  title Plan\n  dateFormat YYYY-MM-DD\n  section Build\n  Write :a1, 2026-01-01, 10d\n  Review :after a1, 5d"],
] as const;
