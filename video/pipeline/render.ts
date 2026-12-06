/**
 * `bun pipeline/render.ts <main|vertical|teaser|teaser-gif>`: renders one composition to `out/`.
 * The free Remotion license applies to this project, so the render passes `free-license`.
 */
const TARGETS = {
  main: { id: "main", file: "main.mp4", flags: ["--codec=h264", "--crf=18"] },
  vertical: { id: "vertical", file: "vertical.mp4", flags: ["--codec=h264", "--crf=18"] },
  teaser: { id: "teaser", file: "teaser.mp4", flags: ["--codec=h264", "--crf=18", "--muted"] },
  "teaser-gif": {
    id: "teaser",
    file: "teaser.gif",
    flags: ["--codec=gif", "--scale=0.5", "--every-nth-frame=2", "--muted"],
  },
} as const;

const name = process.argv[2] ?? "main";
const target = Object.entries(TARGETS).find(([key]) => key === name)?.[1];
if (!target) throw new Error(`Unknown target ${name}. Use: ${Object.keys(TARGETS).join(", ")}`);
const proc = Bun.spawn(
  [
    "bunx",
    "remotion",
    "render",
    "src/index.ts",
    target.id,
    `out/${target.file}`,
    "--license-key=free-license",
    ...target.flags,
  ],
  { cwd: `${import.meta.dir}/..`, stdout: "inherit", stderr: "inherit" },
);
process.exit(await proc.exited);
