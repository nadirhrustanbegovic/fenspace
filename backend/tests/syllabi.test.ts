import { describe, expect, it } from "vitest";
import { baseCode, parseSyllabus, statusLine } from "../scripts/syllabi/parse.ts";

// A made-up page in the shape of the university's syllabus pages (fictional course and people).
const PAGE =
  statusLine(200, "https://example.test/node/1") +
  `<html><head><style>h5 { color: red; }</style></head><body>
<h1 class="page-title"><span>Introduction to Testing</span></h1>
<div class="info-item-label">Course Code</div><div class="info-item-value">TST101</div>
<div class="info-item-label">Academic Year</div><div class="info-item-value"> 2026 - 2027 </div>
<div class="info-item-label">Semester</div><div class="info-item-value">Fall</div>
<h4 class="info-card-title">Lena Example</h4><p class="info-card-subtitle">Lecturer</p>
<h4 class="info-card-title">Sam Sample</h4><p class="info-card-subtitle">Teaching Assistant</p>
<h4 class="info-card-title">Lena Example</h4><p class="info-card-subtitle">Lecturer</p>
<p>Last Update on Sep 1, 2026</p>
<!-- <h5>a comment</h5> -->
<section id="courseAssessment">
  <div class="criteria-percent">40 %</div><h5>Midterm Exam</h5>
  <div class="criteria-percent">60%</div><h5>Final Exam &amp; Project</h5>
</section>
<section id="courseECTSCalculation">
  <div class="criteria-percent">99 %</div><h5>Not part of the assessment</h5>
</section>
<div><h5>Required Textbook </h5><p>1. A Book About Tests, 2nd ed. 2. Another Book on Checks</p></div>
<div><h5>Additional Literature</h5><p>Lecture&nbsp;slides</p></div>
<h4>Attendance Policy</h4><p>Students must adhere to the attendance requirements.</p>
<script>document.write("<h5>Required Textbook</h5>");</script>
</body></html>`;

describe("syllabus pages", () => {
  it("reads the facts the import uses", () => {
    expect(parseSyllabus(PAGE)).toEqual({
      status: 200,
      code: "TST101",
      academicYear: "2026 - 2027",
      semester: "Fall",
      title: "Introduction to Testing",
      lastUpdated: "Sep 1, 2026",
      lecturers: ["Lena Example"],
      assessment: [
        { component: "Midterm Exam", weightPercent: 40 },
        { component: "Final Exam & Project", weightPercent: 60 },
      ],
      required: ["A Book About Tests, 2nd ed.", "Another Book on Checks"],
      recommended: ["Lecture slides"],
      attendance: "Students must adhere to the attendance requirements.",
    });
  });

  it("keeps the download status and copes with an empty page", () => {
    const page = parseSyllabus(statusLine(404, "https://example.test/node/2") + "Not found");
    expect(page.status).toBe(404);
    expect(page.code).toBeNull();
    expect(page.lecturers).toEqual([]);
    expect(page.assessment).toEqual([]);
    expect(page.required).toEqual([]);
    expect(page.attendance).toBeNull();
  });

  it("compares course codes without the section suffix", () => {
    expect(baseCode(" cs303-l ")).toBe("CS303");
    expect(baseCode("MATH201")).toBe("MATH201");
  });
});
