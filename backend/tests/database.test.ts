import { describe, expect, it } from "vitest";
import { COLUMNS, toSqliteValue } from "../scripts/copy-from-mysql.ts";
import { createTables, openDatabase, TABLE_NAMES } from "../src/database.ts";

describe("database", () => {
  it("creates every table, and creating them again is safe", () => {
    const db = openDatabase(":memory:");
    createTables(db);
    TABLE_NAMES.forEach((table) => {
      expect(db.prepare(`SELECT * FROM ${table}`).all()).toEqual([]);
    });
    db.close();
  });

  it("numbers rows itself and keeps the text it was given", () => {
    const db = openDatabase(":memory:");
    const insert = db.prepare("INSERT INTO courses (course_name, course_code) VALUES (?, ?)");
    const first = insert.run("Introduction to Fictional Studies", "FIC 101");
    const second = insert.run("Advanced Fictional Studies", "FIC 201");
    expect(first.lastInsertRowid).toBe(1);
    expect(second.lastInsertRowid).toBe(2);
    expect(db.prepare("SELECT * FROM courses WHERE course_id = ?").get(2)).toEqual({
      course_id: 2,
      course_name: "Advanced Fictional Studies",
      course_code: "FIC 201",
    });
    db.close();
  });

  it("has a copy column list for every table, and each column exists in SQLite", () => {
    const db = openDatabase(":memory:");
    TABLE_NAMES.forEach((table) => {
      const columns = COLUMNS[table];
      expect(columns, table).toBeDefined();
      // Preparing a SELECT fails if any of the columns is missing.
      expect(() => db.prepare(`SELECT ${columns.join(", ")} FROM ${table}`)).not.toThrow();
    });
    db.close();
  });
});

describe("copying values from MySQL", () => {
  it("turns MySQL date-times into ISO 8601 UTC text and keeps dates", () => {
    expect(toSqliteValue("2026-12-22 10:05:09")).toBe("2026-12-22T10:05:09.000Z");
    expect(toSqliteValue("2026-09-28")).toBe("2026-09-28");
  });

  it("leaves other text alone", () => {
    expect(toSqliteValue("CS 303 Digital Design 2026-12-22 10:05:09")).toBe(
      "CS 303 Digital Design 2026-12-22 10:05:09",
    );
    expect(toSqliteValue("")).toBe("");
  });

  it("stores JSON as text and empty values as NULL", () => {
    expect(toSqliteValue([{ kind: "advice", text: "Start early." }])).toBe(
      '[{"kind":"advice","text":"Start early."}]',
    );
    expect(toSqliteValue(null)).toBeNull();
    expect(toSqliteValue(undefined)).toBeNull();
    expect(toSqliteValue(5)).toBe(5);
    expect(toSqliteValue(true)).toBe(1);
  });
});
