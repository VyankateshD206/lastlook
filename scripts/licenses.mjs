import {
  readFile,
  readdir,
  mkdir,
  copyFile,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
const root = process.cwd(),
  pkg = JSON.parse(await readFile("package.json", "utf8"));
const visited = new Set(),
  records = [];
await mkdir("public/licenses", { recursive: true });
async function collect(name) {
  if (visited.has(name)) return;
  visited.add(name);
  const dir = path.join(root, "node_modules", name);
  let data;
  try {
    data = JSON.parse(await readFile(path.join(dir, "package.json"), "utf8"));
  } catch {
    return;
  }
  const files = (await readdir(dir)).filter((f) =>
    /^(licen[cs]e|copying|ofl|notice)(\.|$)/i.test(f),
  );
  const links = [];
  for (const file of files) {
    const dest = `${name.replaceAll("/", "-").replace("@", "")}-${file}`;
    try {
      await copyFile(path.join(dir, file), path.join("public/licenses", dest));
      links.push(`[${file}](/licenses/${dest})`);
    } catch {}
  }
  records.push(
    `| ${name} | ${data.version} | ${typeof data.license === "string" ? data.license : JSON.stringify(data.license) || "See package"} | ${links.join(", ")} |`,
  );
  for (const dependency of Object.keys(data.dependencies || {}))
    await collect(dependency);
}
for (const name of Object.keys(pkg.dependencies)) await collect(name);
const text = `# Third-party notices\n\nLastLook uses the following open-source packages. Their license texts and notices accompany the app under public/licenses. Application logic and layout were implemented for LastLook; no earlier hackathon application was copied.\n\n| Package | Version | License | Notices |\n|---|---|---|---|\n${records.join("\n")}\n\nOCR traineddata is distributed from naptha/tessdata under Apache-2.0; see [tessdata-LICENSE](/licenses/tessdata-LICENSE). The npm language wrappers declare MIT. JSZip is used under its MIT option. Manrope is distributed under the SIL Open Font License. Please retain these notices when distributing the build.\n`;
await writeFile("THIRD_PARTY_NOTICES.md", text);
await writeFile("public/licenses/THIRD_PARTY_NOTICES.md", text);
console.log(`Recorded ${records.length} runtime packages.`);
