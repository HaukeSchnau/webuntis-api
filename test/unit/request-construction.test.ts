import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { WebUntisClient } from "#/client.ts";
import { AppClient } from "#/domains/app/index.ts";
import { ClassregClient } from "#/domains/classreg/index.ts";
import { ExamsClient } from "#/domains/exams/index.ts";
import { MessagesClient } from "#/domains/messages/index.ts";
import { ProfileClient } from "#/domains/profile/index.ts";
import { SchoolyearsClient } from "#/domains/schoolyears/index.ts";
import { SessionClient } from "#/domains/session/index.ts";
import { TimetableClient } from "#/domains/timetable/index.ts";
import { UpstreamRejected } from "#/internal/errors.ts";
import { RawViewApiClient } from "#/internal/rawViewApi.ts";
import { withSchoolYear } from "#/internal/schoolYearContext.ts";
import { jsonResponse, makeCoreTestLayer, makeJwt } from "./helpers.ts";

interface ObservedRequest {
  readonly method: string;
  readonly url: URL;
  readonly query: Readonly<Record<string, string>>;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string | undefined;
}

const decodeBody = (body: { readonly _tag: string; readonly body?: unknown }) => {
  if (body._tag === "Empty") {
    return undefined;
  }

  if (body._tag === "Uint8Array" && body.body instanceof Uint8Array) {
    return new TextDecoder().decode(body.body);
  }

  if (body._tag === "Raw") {
    return typeof body.body === "string" ? body.body : JSON.stringify(body.body);
  }

  return undefined;
};

const expectedHomeworkListBody = JSON.stringify({
  classId: null,
  teacherId: null,
  subjectId: null,
  dateRange: {
    start: "2025-08-14",
    end: "2026-07-01",
  },
  dateRangeType: "SCHOOLYEAR",
});

const expectedComposeRecipientsBody = JSON.stringify({
  filters: [],
  searchText: "sei",
});

const makeRecorderLayer = (
  observed: Array<ObservedRequest>,
  currentSchoolYear: { readonly id: number } | null = { id: 7 },
  failFirstExamRequest = false,
) => {
  let examAttempts = 0;

  return makeCoreTestLayer((request) => {
    const url = new URL(request.url);

    if (url.pathname.endsWith("/index.do")) {
      return new Response("", {
        status: 200,
        headers: { "set-cookie": "JSESSIONID=seed; Path=/;" },
      });
    }

    if (url.pathname.endsWith("/j_spring_security_check")) {
      return new Response("", {
        status: 302,
        headers: { "set-cookie": "JSESSIONID=login; Path=/;" },
      });
    }

    if (url.pathname.endsWith("/api/token/new")) {
      return new Response(makeJwt(), { status: 200 });
    }

    if (url.pathname.endsWith("/api/rest/view/v1/app/data")) {
      return jsonResponse({
        currentSchoolYear,
        tenant: { id: "tenant-42" },
      });
    }

    observed.push({
      method: request.method,
      url,
      query: Object.fromEntries(
        Array.from(request.urlParams, ([key, value]) => [
          key,
          typeof value === "string" ? value : "<redacted>",
        ]),
      ),
      headers: request.headers,
      body: decodeBody(request.body),
    });

    if (
      failFirstExamRequest &&
      url.pathname === "/WebUntis/api/rest/view/v1/exams" &&
      examAttempts++ === 0
    ) {
      return new Response(JSON.stringify({ errorCode: "UNAUTHORIZED" }), {
        status: 401,
        headers: { "content-type": "application/json" },
      });
    }

    switch (url.pathname) {
      case "/WebUntis/api/rest/view/v1/app/platform-application/exam-integrations":
        return jsonResponse([
          {
            active: true,
            id: 5,
            menuName: "Gradebook",
            mobileAppLink: false,
            mobileView: false,
            openInTab: true,
            role: "DEFAULT",
            url: "https://example.com/exams",
            viewType: "EXAMLIST",
          },
        ]);
      case "/WebUntis/api/rest/view/v1/onboarding":
        return jsonResponse({
          type: "TIMETABLE",
          time: "08:00",
          step: "timetable",
        });
      case "/WebUntis/api/rest/view/v1/classreg/homework/meta":
        return jsonResponse({
          classes: [{ id: 1, name: "10A", nameShort: "10A" }],
          teachers: [{ id: 2, name: "TCH", nameShort: "TCH" }],
          subjects: [{ id: 3, name: "Math", nameShort: "MA" }],
          schoolYears: [
            {
              id: 7,
              name: "2025/2026",
              dateRange: {
                start: "2026-03-16",
                end: "2026-03-20",
              },
              parentId: 0,
            },
          ],
        });
      case "/WebUntis/api/rest/view/v1/classreg/lesson-topics/meta":
        return jsonResponse({
          teachingMethods: [],
          blockTopicAllowed: true,
          futureTopicAllowed: true,
          oneDriveAllowed: false,
        });
      case "/WebUntis/api/rest/view/v1/classreg/homework/list":
        return jsonResponse({
          homeworkList: [
            {
              attachments: [],
              id: 222,
              createdByUser: "PER",
              lessonId: 14894,
              completed: false,
              date: "2025-08-14",
              dueDate: "2025-08-19",
              remark: "",
              subject: {
                id: 318,
                name: "sn1",
                nameShort: "sn1",
              },
              homework: "Ideen fur ein Video einsammeln.",
            },
          ],
        });
      case "/WebUntis/api/rest/view/v1/exams":
        return jsonResponse({
          exams: [],
          withDeleted: false,
        });
      case "/WebUntis/api/rest/view/v1/exams/filter":
        return jsonResponse({
          examTypes: [],
          subjects: [],
          classes: [],
          teachers: [],
        });
      case "/WebUntis/api/rest/view/v1/exams/statistics":
        return jsonResponse({
          exams: [],
        });
      case "/WebUntis/api/rest/view/v1/exams/for-class":
        return jsonResponse({
          examsDone: [],
          examsUpcoming: [],
          examsFuture: [],
        });
      case "/WebUntis/api/rest/view/v1/exams/42":
        return jsonResponse({
          examId: 42,
          examType: {
            id: 1,
            shortName: "K",
            longName: "Klausur",
            displayName: "Klausur",
            gradingScaleId: 1,
          },
          gradingScale: {
            id: 1,
            shortName: "N",
            longName: "Notes",
            displayName: "Notes",
          },
          examName: "Exam",
          examText: "Exam text",
          examStart: "2026-03-16T08:00:00",
          examEnd: "2026-03-16T09:00:00",
          examDuration: 60,
          examBooked: "2026-03-15T08:00:00",
          examBookedUser: {
            id: 1,
            shortName: "T1",
            longName: "Teacher 1",
            displayName: "Teacher 1",
          },
          examReturned: null,
          examReturnedUser: null,
          examModified: "2026-03-15T09:00:00",
          examModifiedUser: {
            id: 1,
            shortName: "T1",
            longName: "Teacher 1",
            displayName: "Teacher 1",
          },
          numStudents: 0,
          subject: {
            id: 2,
            shortName: "MA",
            longName: "Math",
            displayName: "Math",
          },
          classes: [],
          teachers: [],
          studentgroup: {
            id: 3,
            shortName: "10A",
            longName: "10A",
            displayName: "10A",
          },
          students: [],
          invigilators: [],
          rooms: [],
          lessonId: 1,
          exported: false,
          deleted: false,
          isUntisExam: false,
          canEdit: true,
          canDelete: true,
          canReadGrades: true,
          canWriteGrades: false,
        });
      case "/WebUntis/api/rest/view/v1/messages/permissions":
        return jsonResponse({
          recipientOptions: ["STAFF"],
          allowRequestReadConfirmation: true,
          recipientSearchMaxResult: 25,
          showDraftsTab: true,
          showSentTab: true,
          canForbidReplies: true,
          maxFileSize: 10,
          maxFileCount: 3,
        });
      case "/WebUntis/api/rest/view/v1/messages/recipients/STAFF/filter":
        return jsonResponse({
          filters: [
            {
              type: "STAFF",
              items: ["Teachers"],
            },
          ],
        });
      case "/WebUntis/api/rest/view/v2/messages/recipients/STAFF/filter":
        return jsonResponse({
          users: [
            {
              id: 7,
              displayName: "SEI",
              imageUrl: null,
              role: "TEACHER",
              tags: [],
              className: null,
            },
          ],
        });
      case "/WebUntis/api/rest/view/v1/messages/recipients/STAFF/search":
        return jsonResponse([
          {
            personId: 1,
            className: null,
            displayName: "Anna Teacher",
            imageUrl: null,
            role: "STAFF",
          },
        ]);
      case "/WebUntis/api/rest/view/v1/messages/42":
        return jsonResponse({
          id: 42,
          subject: "Subject",
          content: "Body",
          sender: {
            className: null,
            displayName: "Teacher",
            imageUrl: null,
            userId: 2,
          },
          sentDateTime: "2026-03-16T08:00:00",
          allowMessageDeletion: false,
          attachments: [],
          blobAttachment: null,
          storageAttachments: [],
          isReply: false,
          isReplyAllowed: true,
          isReportMessage: false,
          isReplyForbidden: false,
          replyHistory: [],
          requestConfirmation: null,
        });
      case "/WebUntis/api/rest/view/v1/messages/42/reply-form":
        return jsonResponse({
          subject: "Reply",
          recipient: {
            id: 1,
            className: null,
            displayName: "Teacher",
          },
          replyHistory: [],
        });
      case "/WebUntis/api/rest/view/v1/profile/user-email":
        return jsonResponse({
          email: "teacher@example.com",
        });
      case "/WebUntis/api/rest/view/v1/schoolyears":
        return jsonResponse([
          {
            id: 7,
            name: "2025/2026",
            dateRange: {
              start: "2026-03-16",
              end: "2026-03-20",
            },
          },
        ]);
      case "/WebUntis/api/rest/view/v1/session/status":
        return jsonResponse({
          expiresInMs: 1000,
        });
      case "/WebUntis/api/rest/view/v1/timetable/entries":
        return jsonResponse({
          format: 1,
          days: [
            {
              date: "2026-03-16",
              resourceType: "ROOM",
              resource: {
                id: 1,
                shortName: "R1",
                longName: "Room 1",
                displayName: "Room 1",
              },
              status: "REGULAR",
              dayEntries: [],
              gridEntries: [],
              backEntries: [],
            },
          ],
          errors: [],
        });
      case "/WebUntis/api/rest/view/v1/test/validation-error":
        return new Response(
          JSON.stringify({
            errorCode: "VALIDATION_ERROR",
            errorMessage: "Exactly one resource required",
          }),
          { status: 400, headers: { "content-type": "application/json" } },
        );
      case "/WebUntis/api/rest/view/v1/timetable/entriesWeekOverview":
        return jsonResponse({
          slots: [],
          days: [],
        });
      case "/WebUntis/api/rest/view/v1/timetable/grid":
        return jsonResponse({
          firstDayOfWeek: "MONDAY",
          studentFormat: 1,
          classFormat: 1,
          subjectFormat: 1,
          teacherFormat: 1,
          roomFormat: 1,
          resourceFormat: 1,
          formatDefinitions: [
            {
              id: 1,
              name: "Default",
              longname: "Default",
              showStartEndTimeOfSlots: true,
              showStartEndTime: true,
              showCancellations: true,
              showExternalCalendars: false,
              hideDetails: false,
              minRows: 6,
              duration: {
                start: "08:00",
                end: "13:00",
              },
              timeGridType: "CLOCK_HOURS",
              timeGridDays: ["MONDAY"],
              timeGridSlots: [
                {
                  name: "1",
                  number: 1,
                  duration: {
                    start: "08:00",
                    end: "08:45",
                  },
                },
              ],
            },
          ],
        });
      default:
        return jsonResponse([]);
    }
  });
};

const getLast = (observed: Array<ObservedRequest>) => {
  const request = observed.at(-1);

  return request === undefined
    ? Effect.die("Expected at least one observed request")
    : Effect.succeed(request);
};

describe("request descriptors", () => {
  it.effect("scopes supported requests to a historical school year", () => {
    const observed: Array<ObservedRequest> = [];

    return Effect.gen(function* () {
      const client = yield* WebUntisClient;

      yield* Effect.all(
        [client.exams.list(), client.timetable.getGrid(), client.classreg.getHomeworkMeta],
        { concurrency: 1 },
      ).pipe(withSchoolYear(6));

      expect(observed).toHaveLength(3);
      expect(observed.map((request) => request.headers["x-webuntis-api-school-year-id"])).toEqual([
        "6",
        "6",
        "6",
      ]);
    }).pipe(Effect.provide(makeRecorderLayer(observed)));
  });

  it.effect("does not add a historical header to school-year-independent requests", () => {
    const observed: Array<ObservedRequest> = [];

    return Effect.gen(function* () {
      const client = yield* WebUntisClient;

      yield* client.schoolyears.list.pipe(withSchoolYear(6));

      expect((yield* getLast(observed)).headers["x-webuntis-api-school-year-id"]).toBeUndefined();
    }).pipe(Effect.provide(makeRecorderLayer(observed)));
  });

  it.effect("restores nested school-year scopes", () => {
    const observed: Array<ObservedRequest> = [];

    return Effect.gen(function* () {
      const client = yield* WebUntisClient;

      yield* Effect.gen(function* () {
        yield* client.exams.list({ start: "2026-01-01", end: "2026-01-01" });
        yield* client.exams
          .list({ start: "2026-02-01", end: "2026-02-01" })
          .pipe(withSchoolYear(4));
        yield* client.exams.list({ start: "2026-03-01", end: "2026-03-01" });
      }).pipe(withSchoolYear(6));

      expect(observed.map((request) => request.headers["x-webuntis-api-school-year-id"])).toEqual([
        "6",
        "4",
        "6",
      ]);
    }).pipe(Effect.provide(makeRecorderLayer(observed)));
  });

  it.effect("isolates concurrent school-year scopes", () => {
    const observed: Array<ObservedRequest> = [];

    return Effect.gen(function* () {
      const client = yield* WebUntisClient;

      yield* Effect.all(
        [
          client.exams.list({ start: "2026-06-01", end: "2026-06-01" }).pipe(withSchoolYear(6)),
          client.exams.list({ start: "2026-04-01", end: "2026-04-01" }).pipe(withSchoolYear(4)),
        ],
        { concurrency: 2 },
      );

      expect(
        Object.fromEntries(
          observed.map((request) => [
            request.query["start"],
            request.headers["x-webuntis-api-school-year-id"],
          ]),
        ),
      ).toEqual({ "2026-06-01": "6", "2026-04-01": "4" });
    }).pipe(Effect.provide(makeRecorderLayer(observed)));
  });

  it.effect("adds an explicit school year when no year is active", () => {
    const observed: Array<ObservedRequest> = [];

    return Effect.gen(function* () {
      const client = yield* WebUntisClient;

      yield* client.timetable.getGrid().pipe(withSchoolYear(6));

      expect((yield* getLast(observed)).headers["x-webuntis-api-school-year-id"]).toBe("6");
    }).pipe(Effect.provide(makeRecorderLayer(observed, null)));
  });

  it.effect("retains the school-year scope when authentication is retried", () => {
    const observed: Array<ObservedRequest> = [];

    return Effect.gen(function* () {
      const client = yield* WebUntisClient;

      yield* client.exams.list().pipe(withSchoolYear(6));

      const examRequests = observed.filter(
        (request) => request.url.pathname === "/WebUntis/api/rest/view/v1/exams",
      );

      expect(examRequests).toHaveLength(2);
      expect(
        examRequests.map((request) => request.headers["x-webuntis-api-school-year-id"]),
      ).toEqual(["6", "6"]);
    }).pipe(Effect.provide(makeRecorderLayer(observed, { id: 7 }, true)));
  });

  it.effect("app routes use auth-only policy for onboarding", () => {
    const observed: Array<ObservedRequest> = [];

    return Effect.gen(function* () {
      const app = yield* AppClient;
      yield* app.getOnboarding({ type: "TIMETABLE" });

      const request = yield* getLast(observed);
      expect(request.method).toBe("GET");
      expect(request.url.pathname).toBe("/WebUntis/api/rest/view/v1/onboarding");
      expect(request.query["type"]).toBe("TIMETABLE");
      expect(request.headers["x-webuntis-api-school-year-id"]).toBeUndefined();
    }).pipe(Effect.provide(makeRecorderLayer(observed)));
  });

  it.effect("app exam integrations routes stay auth-only", () => {
    const observed: Array<ObservedRequest> = [];

    return Effect.gen(function* () {
      const app = yield* AppClient;
      const integrations = yield* app.getExamIntegrations;

      expect(integrations).toEqual([
        {
          active: true,
          id: 5,
          menuName: "Gradebook",
          mobileAppLink: false,
          mobileView: false,
          openInTab: true,
          role: "DEFAULT",
          url: "https://example.com/exams",
          viewType: "EXAMLIST",
        },
      ]);

      const request = yield* getLast(observed);
      expect(request.method).toBe("GET");
      expect(request.url.pathname).toBe(
        "/WebUntis/api/rest/view/v1/app/platform-application/exam-integrations",
      );
      expect(request.headers["x-webuntis-api-school-year-id"]).toBeUndefined();
    }).pipe(Effect.provide(makeRecorderLayer(observed)));
  });

  it.effect("classreg read-only routes use the proven live contracts", () => {
    const observed: Array<ObservedRequest> = [];

    return Effect.gen(function* () {
      const classreg = yield* ClassregClient;
      yield* classreg.getHomeworkMeta;

      const homeworkMetaRequest = yield* getLast(observed);
      expect(homeworkMetaRequest.url.pathname).toBe(
        "/WebUntis/api/rest/view/v1/classreg/homework/meta",
      );
      expect(homeworkMetaRequest.headers["x-webuntis-api-school-year-id"]).toBeUndefined();

      yield* classreg.getLessonTopicsMeta;

      const lessonTopicsMetaRequest = yield* getLast(observed);
      expect(lessonTopicsMetaRequest.method).toBe("GET");
      expect(lessonTopicsMetaRequest.url.pathname).toBe(
        "/WebUntis/api/rest/view/v1/classreg/lesson-topics/meta",
      );
      expect(lessonTopicsMetaRequest.headers["x-webuntis-api-school-year-id"]).toBeUndefined();

      yield* classreg.getHomeworkList({
        classId: null,
        teacherId: null,
        subjectId: null,
        dateRange: {
          start: "2025-08-14",
          end: "2026-07-01",
        },
        dateRangeType: "SCHOOLYEAR",
      });

      const homeworkListRequest = yield* getLast(observed);
      expect(homeworkListRequest.method).toBe("POST");
      expect(homeworkListRequest.url.pathname).toBe(
        "/WebUntis/api/rest/view/v1/classreg/homework/list",
      );
      expect(homeworkListRequest.body).toBe(expectedHomeworkListBody);
      expect(homeworkListRequest.headers["x-webuntis-api-school-year-id"]).toBeUndefined();
    }).pipe(Effect.provide(makeRecorderLayer(observed)));
  });

  it.effect("exam detail routes use id path segments without school-year headers", () => {
    const observed: Array<ObservedRequest> = [];

    return Effect.gen(function* () {
      const exams = yield* ExamsClient;
      yield* exams.getExam({ id: 42 });

      const request = yield* getLast(observed);
      expect(request.url.pathname).toBe("/WebUntis/api/rest/view/v1/exams/42");
      expect(request.headers["x-webuntis-api-school-year-id"]).toBeUndefined();
    }).pipe(Effect.provide(makeRecorderLayer(observed)));
  });

  it.effect("exam list routes accept browser-observed date filters", () => {
    const observed: Array<ObservedRequest> = [];

    return Effect.gen(function* () {
      const exams = yield* ExamsClient;
      yield* exams.list({
        start: "2026-05-04",
        end: "2026-05-10",
        withDeleted: false,
      });

      const listRequest = yield* getLast(observed);
      expect(listRequest.url.pathname).toBe("/WebUntis/api/rest/view/v1/exams");
      expect(listRequest.query["start"]).toBe("2026-05-04");
      expect(listRequest.query["end"]).toBe("2026-05-10");
      expect(listRequest.query["withDeleted"]).toBe("false");

      yield* exams.getFilter({
        start: "2026-05-04",
        end: "2026-05-10",
      });

      const filterRequest = yield* getLast(observed);
      expect(filterRequest.url.pathname).toBe("/WebUntis/api/rest/view/v1/exams/filter");
      expect(filterRequest.query["start"]).toBe("2026-05-04");
      expect(filterRequest.query["end"]).toBe("2026-05-10");

      yield* exams.getStatistics({
        start: "2026-05-04",
        end: "2026-05-10",
      });

      const statisticsRequest = yield* getLast(observed);
      expect(statisticsRequest.url.pathname).toBe("/WebUntis/api/rest/view/v1/exams/statistics");
      expect(statisticsRequest.query["start"]).toBe("2026-05-04");
      expect(statisticsRequest.query["end"]).toBe("2026-05-10");
    }).pipe(Effect.provide(makeRecorderLayer(observed)));
  });

  it.effect("exposes class exam buckets as a read-only route", () => {
    const observed: Array<ObservedRequest> = [];

    return Effect.gen(function* () {
      const client = yield* WebUntisClient;
      const result = yield* client.exams.getForClass.pipe(withSchoolYear(6));

      expect(result).toEqual({
        examsDone: [],
        examsUpcoming: [],
        examsFuture: [],
      });
      const request = yield* getLast(observed);
      expect(request.method).toBe("GET");
      expect(request.url.pathname).toBe("/WebUntis/api/rest/view/v1/exams/for-class");
      expect(request.headers["x-webuntis-api-school-year-id"]).toBe("6");
    }).pipe(Effect.provide(makeRecorderLayer(observed)));
  });

  it.effect("message permissions routes require metadata headers", () => {
    const observed: Array<ObservedRequest> = [];

    return Effect.gen(function* () {
      const messages = yield* MessagesClient;
      yield* messages.getPermissions;

      const request = yield* getLast(observed);
      expect(request.url.pathname).toBe("/WebUntis/api/rest/view/v1/messages/permissions");
      expect(request.headers["x-webuntis-api-school-year-id"]).toBe("7");
    }).pipe(Effect.provide(makeRecorderLayer(observed)));
  });

  it.effect("message recipient routes keep legacy v1 and additive v2 contracts", () => {
    const observed: Array<ObservedRequest> = [];

    return Effect.gen(function* () {
      const messages = yield* MessagesClient;
      yield* messages.getRecipientFilter({ recipientOption: "STAFF" });

      const filterRequest = yield* getLast(observed);
      expect(filterRequest.url.pathname).toBe(
        "/WebUntis/api/rest/view/v1/messages/recipients/STAFF/filter",
      );

      yield* messages.filterComposeRecipients({
        recipientOption: "STAFF",
        searchText: "sei",
      });

      const composeRequest = yield* getLast(observed);
      expect(composeRequest.method).toBe("POST");
      expect(composeRequest.url.pathname).toBe(
        "/WebUntis/api/rest/view/v2/messages/recipients/STAFF/filter",
      );
      expect(composeRequest.body).toBe(expectedComposeRecipientsBody);
      expect(composeRequest.headers["x-webuntis-api-school-year-id"]).toBeUndefined();

      yield* messages.searchRecipients({
        recipientOption: "STAFF",
        searchText: "anna",
      });

      const searchRequest = yield* getLast(observed);
      expect(searchRequest.url.pathname).toBe(
        "/WebUntis/api/rest/view/v1/messages/recipients/STAFF/search",
      );
      expect(searchRequest.query["searchText"]).toBe("anna");
      expect(searchRequest.headers["x-webuntis-api-school-year-id"]).toBeUndefined();
    }).pipe(Effect.provide(makeRecorderLayer(observed)));
  });

  it.effect("message detail routes use request-object ids", () => {
    const observed: Array<ObservedRequest> = [];

    return Effect.gen(function* () {
      const messages = yield* MessagesClient;
      yield* messages.getMessage({ id: 42 });

      const detailRequest = yield* getLast(observed);
      expect(detailRequest.url.pathname).toBe("/WebUntis/api/rest/view/v1/messages/42");

      yield* messages.getReplyForm({ id: 42 });

      const replyRequest = yield* getLast(observed);
      expect(replyRequest.url.pathname).toBe("/WebUntis/api/rest/view/v1/messages/42/reply-form");
    }).pipe(Effect.provide(makeRecorderLayer(observed)));
  });

  it.effect("profile email routes require metadata headers", () => {
    const observed: Array<ObservedRequest> = [];

    return Effect.gen(function* () {
      const profile = yield* ProfileClient;
      yield* profile.getUserEmail;

      const request = yield* getLast(observed);
      expect(request.url.pathname).toBe("/WebUntis/api/rest/view/v1/profile/user-email");
      expect(request.headers["x-webuntis-api-school-year-id"]).toBe("7");
    }).pipe(Effect.provide(makeRecorderLayer(observed)));
  });

  it.effect("schoolyears routes stay auth-only", () => {
    const observed: Array<ObservedRequest> = [];

    return Effect.gen(function* () {
      const schoolyears = yield* SchoolyearsClient;
      yield* schoolyears.list;

      const request = yield* getLast(observed);
      expect(request.url.pathname).toBe("/WebUntis/api/rest/view/v1/schoolyears");
      expect(request.headers["x-webuntis-api-school-year-id"]).toBeUndefined();
    }).pipe(Effect.provide(makeRecorderLayer(observed)));
  });

  it.effect("session status routes post bodies without school-year headers", () => {
    const observed: Array<ObservedRequest> = [];

    return Effect.gen(function* () {
      const session = yield* SessionClient;
      yield* session.getStatus({ clientTimeZone: "Europe/Berlin" });

      const request = yield* getLast(observed);
      expect(request.method).toBe("POST");
      expect(request.url.pathname).toBe("/WebUntis/api/rest/view/v1/session/status");
      expect(request.headers["x-webuntis-api-school-year-id"]).toBeUndefined();
    }).pipe(Effect.provide(makeRecorderLayer(observed)));
  });

  it.effect("timetable entry routes encode query params and metadata headers", () => {
    const observed: Array<ObservedRequest> = [];

    return Effect.gen(function* () {
      const timetable = yield* TimetableClient;
      yield* timetable.getEntries({
        start: "2026-03-16",
        end: "2026-03-20",
        resourceType: "ROOM",
        resource: 2,
        timetableType: "STANDARD",
        format: 3,
        layout: "START_TIME",
        periodTypes: "STANDARD",
      });

      const request = yield* getLast(observed);
      expect(request.url.pathname).toBe("/WebUntis/api/rest/view/v1/timetable/entries");
      expect(request.query["resources"]).toBe("2");
      expect(request.query["resourceType"]).toBe("ROOM");
      expect(request.headers["x-webuntis-api-school-year-id"]).toBe("7");
    }).pipe(Effect.provide(makeRecorderLayer(observed)));
  });

  it.effect("rejected requests carry the WebUntis error code and response body", () =>
    Effect.gen(function* () {
      const raw = yield* RawViewApiClient;

      const error = yield* raw
        .getJson("api/rest/view/v1/test/validation-error")
        .pipe(Effect.asVoid, Effect.flip);

      expect(error).toBeInstanceOf(UpstreamRejected);
      expect(error).toMatchObject({ status: 400, errorCode: "VALIDATION_ERROR" });
      expect(error.message).toBe(
        'HTTP 400 for GET api/rest/view/v1/test/validation-error: {"errorCode":"VALIDATION_ERROR","errorMessage":"Exactly one resource required"}',
      );
    }).pipe(Effect.provide(makeRecorderLayer([]))),
  );

  it.effect("timetable grid routes use request-object inputs", () => {
    const observed: Array<ObservedRequest> = [];

    return Effect.gen(function* () {
      const timetable = yield* TimetableClient;
      yield* timetable.getGrid({ timetableType: "SUBSTITUTION" });

      const request = yield* getLast(observed);
      expect(request.url.pathname).toBe("/WebUntis/api/rest/view/v1/timetable/grid");
      expect(request.query["timetableType"]).toBe("SUBSTITUTION");
      expect(request.headers["x-webuntis-api-school-year-id"]).toBe("7");
    }).pipe(Effect.provide(makeRecorderLayer(observed)));
  });

  it.effect("timetable week overview matches browser query shape", () => {
    const observed: Array<ObservedRequest> = [];

    return Effect.gen(function* () {
      const timetable = yield* TimetableClient;
      yield* timetable.getEntriesWeekOverview({
        start: "2026-05-04",
        end: "2026-05-08",
        resourceType: "ROOM",
        resources: [1],
      });

      const request = yield* getLast(observed);
      expect(request.url.pathname).toBe("/WebUntis/api/rest/view/v1/timetable/entriesWeekOverview");
      expect(request.query["start"]).toBe("2026-05-04");
      expect(request.query["end"]).toBe("2026-05-08");
      expect(request.query["resourceType"]).toBe("ROOM");
      expect(request.query["resources"]).toBe("1");
      expect(request.query["timetableType"]).toBeUndefined();
    }).pipe(Effect.provide(makeRecorderLayer(observed)));
  });
});
