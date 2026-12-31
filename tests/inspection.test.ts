import { it, expect } from "vitest";
import JSZip from "jszip";
import { inspectDocx, hygiene, xmlDocument } from "../src/lib/inspection";
import type { Doc } from "../src/lib/review";
it("recognizes underscore-separated filename markers without flagging ordinary words", () => {
  const file: Doc = {
    id: "a",
    name: "Resume_Final_v4.pdf",
    role: "resume",
    size: 100,
    pages: ["Alex"],
    hash: "a",
  };
  expect(hygiene(file).map((f) => f.code)).toEqual(["filename"]);
  expect(
    hygiene({ ...file, name: "Draft_resume.pdf" }).map((f) => f.code),
  ).toEqual(["filename"]);
  expect(hygiene({ ...file, name: "Alex_Copywriter_Resume.pdf" })).toEqual([]);
});
it("inspects actual Word namespaces, comments, revisions, properties and relationship links", async () => {
  const zip = new JSZip();
  zip.file(
    "word/document.xml",
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:ins><w:r/></w:ins><w:del><w:r/></w:del></w:document>',
  );
  zip.file(
    "word/comments.xml",
    '<w:comments xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:comment w:id="0"/></w:comments>',
  );
  zip.file(
    "docProps/core.xml",
    '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:creator>Template Author</dc:creator></cp:coreProperties>',
  );
  zip.file(
    "word/_rels/document.xml.rels",
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" TargetMode="External" Target="https://linkedin.com/in/your-handle"/></Relationships>',
  );
  const inspection = await inspectDocx(zip);
  expect(inspection.comments).toBe(1);
  expect(inspection.trackedChanges).toBe(2);
  expect(inspection.metadata.creator).toBe("Template Author");
  const doc: Doc = {
    id: "a",
    name: "Resume_Final_v4 (1).docx",
    role: "resume",
    size: 100,
    pages: ["Alex Morgan"],
    hash: "a",
    inspection,
  };
  expect(hygiene(doc).map((f) => f.code)).toEqual([
    "filename",
    "comments",
    "tracked-changes",
    "metadata",
    "link-hygiene",
  ]);
});
it("rejects XML entity definitions and distinguishes printed URLs from link annotations", () => {
  expect(() =>
    xmlDocument('<!DOCTYPE a [<!ENTITY x "secret">]><a>&x;</a>'),
  ).toThrow();
  const doc: Doc = {
    id: "a",
    name: "resume.pdf",
    role: "resume",
    size: 100,
    pages: ["https://portfolio.test/project"],
    hash: "a",
    inspection: {
      metadata: {},
      comments: 0,
      trackedChanges: 0,
      links: [],
      limitations: [],
    },
  };
  expect(hygiene(doc).map((f) => f.code)).toEqual(["unclickable-link"]);
  doc.inspection!.links = [{ url: "https://portfolio.test/project", page: 1 }];
  expect(hygiene(doc)).toEqual([]);
});
