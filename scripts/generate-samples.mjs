import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { mkdir, writeFile } from "node:fs/promises";
const root = new URL("../public/samples/", import.meta.url);
await mkdir(root, { recursive: true });
for (const fixed of [false, true])
  for (const role of ["resume", "cover-letter", "transcript"]) {
    const pdf = await PDFDocument.create();
    const page = pdf.addPage([595, 842]);
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    const name = role === "transcript" && !fixed ? "Riya Patel" : "Alex Morgan";
    page.drawRectangle({
      x: 42,
      y: 775,
      width: 40,
      height: 5,
      color: rgb(0.09, 0.43, 0.34),
    });
    page.drawText(name, { x: 42, y: 730, size: 28, font: bold });
    page.drawText(role.toUpperCase().replace("-", " "), {
      x: 42,
      y: 693,
      size: 12,
      font: bold,
    });
    const lines =
      role === "resume"
        ? [
            "Email: alex@example.com",
            "Education: B.Tech. Computer Science, 2027",
            "GPA: 3.85/4.0",
            "Expected graduation: May 2027",
            "Phone: 9876543210",
            "Project: An accessible student resource directory.",
            "Skills: JavaScript, Python, user research.",
          ]
        : role === "cover-letter"
          ? [
              "Email: alex@example.com",
              `Dear ${fixed ? "Northstar Labs" : "[Company Name]"} team,`,
              `Company: ${fixed ? "Northstar Labs" : "Previous Labs"}`,
              `Phone: ${fixed ? "9876543210" : "9123456789"}`,
              "I am applying for the summer engineering internship.",
              "I enjoy building reliable tools that help people.",
              "Sincerely, Alex Morgan",
            ]
          : [
              `Student name: ${name}`,
              `Email: ${fixed ? "alex@example.com" : "riya@example.com"}`,
              "Programme: B.Tech. Computer Science",
              "Academic year: 2026-2027",
              `Cumulative GPA: ${fixed ? "3.85" : "3.79"}/4.0`,
              `Graduation: ${fixed ? "May" : "June"} 2027`,
              "Semester result: Completed",
            ];
    lines.forEach((line, i) =>
      page.drawText(line, { x: 42, y: 640 - i * 32, size: 13, font }),
    );
    page.drawText("Synthetic demonstration document. Not an official record.", {
      x: 42,
      y: 55,
      size: 10,
      font,
      color: rgb(0.4, 0.4, 0.4),
    });
    await writeFile(
      new URL(`${fixed ? "fixed" : "sample"}-${role}.pdf`, root),
      await pdf.save(),
    );
  }
