import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import ProductList from "../../Product/ProductList";
import ProductFaq from "../../Product/ProductFaq";
import FaqList from "./FaqList";
import FaqEdit from "./FaqEdit";

jest.mock("../../../SEOMetaTag", () => () => null);
jest.mock("../../../lib/supabase", () => ({ supabase: { from: jest.fn() } }));
jest.mock("react-router-dom", () => {
  const { TextEncoder, TextDecoder } = require("util");
  global.TextEncoder = TextEncoder;
  global.TextDecoder = TextDecoder;
  return require("react-router");
}, { virtual: true });
jest.mock("@dnd-kit/core", () => ({
  DndContext: ({ children, onDragEnd }) => <div><button type="button" onClick={() => onDragEnd({ active: { id: "saved-1" }, over: { id: "saved-2" } })}>테스트 순서 변경</button>{children}</div>,
  closestCenter: jest.fn(),
  PointerSensor: jest.fn(),
  KeyboardSensor: jest.fn(),
  useSensor: jest.fn(),
  useSensors: jest.fn(),
}));
jest.mock("@dnd-kit/sortable", () => ({
  arrayMove: (items, from, to) => { const result = [...items]; result.splice(to, 0, result.splice(from, 1)[0]); return result; },
  SortableContext: ({ children }) => <div>{children}</div>,
  sortableKeyboardCoordinates: jest.fn(),
  useSortable: () => ({ attributes: {}, listeners: {}, setNodeRef: jest.fn() }),
  verticalListSortingStrategy: jest.fn(),
}));

const { supabase } = require("../../../lib/supabase");
let tables;
let writes;
let failInsert;

const builder = (table) => {
  let action = "select";
  let payload;
  const filters = [];
  const orders = [];
  let range;
  let singular = false;
  const query = {
    select: () => query,
    eq: (field, value) => { filters.push([field, value]); return query; },
    order: (field, options) => { orders.push([field, options?.ascending !== false]); return query; },
    limit: (size) => { range = [0, size - 1]; return query; },
    range: (start, end) => { range = [start, end]; return query; },
    update: (value) => { action = "update"; payload = value; return query; },
    insert: (value) => { action = "insert"; payload = value; return query; },
    delete: () => { action = "delete"; return query; },
    single: () => { singular = true; return query; },
    maybeSingle: () => { singular = true; return query; },
    then: (resolve) => {
      let rows = tables[table].filter((row) => filters.every(([key, value]) => row[key] === value));
      if (action === "select" && orders.length) {
        rows.sort((a, b) => {
          for (const [field, ascending] of orders) {
            if (a[field] < b[field]) return ascending ? -1 : 1;
            if (a[field] > b[field]) return ascending ? 1 : -1;
          }
          return 0;
        });
      }
      if (action !== "select") writes.push({ table, action, payload, filters });
      if (action === "insert" && failInsert) return Promise.resolve(resolve({ data: null, error: { message: "insert failed" } }));
      if (action === "insert") {
        const row = { ...payload, id: 100 };
        tables[table].push(row);
        rows = [row];
      } else if (action === "update") {
        rows.forEach((row) => Object.assign(row, payload));
      } else if (action === "delete") {
        tables[table] = tables[table].filter((row) => !rows.includes(row));
      }
      const count = rows.length;
      if (range) rows = rows.slice(range[0], range[1] + 1);
      return Promise.resolve(resolve({ data: singular ? rows[0] || null : rows.map((row) => ({ ...row })), count, error: null }));
    },
  };
  return query;
};

beforeEach(() => {
  tables = {
    product_list: [{ type: "prod1", name: "유속계", description: "설명", content: [] }, { type: "prod3", name: "압력계", description: "설명", content: [] }],
    faq_list: [{ id: 10, type: "prod1", title: "유속계 FAQ", description: "FAQ 설명" }, { id: 20, type: "prod2", title: "파고계 FAQ", description: "파고계 설명" }],
    product_faq: [{ id: 1, type: "prod1", sort: 1, question: "첫 질문", answer: "첫 답변" }, { id: 2, type: "prod1", sort: 2, question: "둘째 질문", answer: "둘째 답변" }, { id: 3, type: "prod2", sort: 1, question: "파고계 질문", answer: "파고계 답변" }],
  };
  writes = [];
  failInsert = false;
  supabase.from.mockImplementation(builder);
});

const show = (path, route, element) => render(<MemoryRouter initialEntries={[path]}><Routes><Route path={route} element={element} /></Routes></MemoryRouter>);

test("제품 목록에서 FAQ가 있는 제품군만 링크를 표시한다", async () => {
  const { unmount } = show("/product/list?target=prod1", "/product/list", <ProductList />);
  const faqLink = await screen.findByRole("link", { name: /유속계 자주 묻는 질문/ });
  expect(faqLink).toHaveAttribute("href", "/product/faq?target=prod1");
  expect(faqLink.closest("tr").previousElementSibling).toHaveTextContent("설명");
  expect(faqLink).not.toHaveClass("fixed");
  unmount();
  show("/product/list?target=prod3", "/product/list", <ProductList />);
  await screen.findByText("압력계");
  expect(screen.queryByText("압력계 자주 묻는 질문")).not.toBeInTheDocument();
});

test("사용자 FAQ는 해당 type의 제목, 질문과 답변을 표시한다", async () => {
  show("/product/faq?target=prod2", "/product/faq", <ProductFaq />);
  expect(await screen.findByRole("heading", { name: "파고계 FAQ" })).toBeInTheDocument();
  expect(screen.getByText("Q : 파고계 질문")).toBeInTheDocument();
  expect(screen.queryByText("Q : 첫 질문")).not.toBeInTheDocument();
});

test("사용자 FAQ를 sort 오름차순으로 표시한다", async () => {
  tables.product_faq[0].sort = 5;
  tables.product_faq[1].sort = 1;
  show("/product/faq?target=prod1", "/product/faq", <ProductFaq />);
  await screen.findByText("Q : 첫 질문");
  expect(screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent)).toEqual(["Q : 둘째 질문", "Q : 첫 질문"]);
});

test("관리자 목록의 제품군 필터는 해당 질문만 표시한다", async () => {
  show("/admin/faq", "/admin/faq", <FaqList />);
  await screen.findByText("첫 질문");
  fireEvent.change(screen.getByLabelText("제품군"), { target: { value: "prod2" } });
  expect(await screen.findByText("파고계 질문")).toBeInTheDocument();
  expect(screen.queryByText("첫 질문")).not.toBeInTheDocument();
});

test("관리자가 제목과 질문을 수정하고 순서와 삭제 및 추가를 저장한다", async () => {
  show("/admin/faq/prod1", "/admin/faq/:type", <FaqEdit />);
  const title = await screen.findByLabelText("제목");
  fireEvent.change(title, { target: { value: "새 제목" } });
  fireEvent.click(screen.getByText("테스트 순서 변경"));
  const questions = screen.getAllByLabelText("질문");
  expect(questions[0]).toHaveValue("둘째 질문");
  fireEvent.change(questions[0], { target: { value: "수정 질문" } });
  fireEvent.click(within(questions[1].closest(".flex.gap-3")).getByRole("button", { name: "삭제" }));
  fireEvent.click(screen.getByText("+ 항목 추가"));
  fireEvent.change(screen.getAllByLabelText("질문")[1], { target: { value: "새 질문" } });
  fireEvent.change(screen.getAllByLabelText("답변")[1], { target: { value: "새 답변" } });
  fireEvent.click(screen.getByRole("button", { name: "저장" }));
  await screen.findByRole("status");
  expect(tables.faq_list[0].title).toBe("새 제목");
  expect(tables.product_faq.filter((item) => item.type === "prod1")).toEqual(expect.arrayContaining([
    expect.objectContaining({ id: 2, question: "수정 질문", sort: 1 }),
    expect.objectContaining({ question: "새 질문", answer: "새 답변", sort: 2 }),
  ]));
  expect(tables.product_faq.find((item) => item.id === 1)).toBeUndefined();
  expect(tables.product_faq.find((item) => item.id === 3).question).toBe("파고계 질문");
});

test("질문을 드래그한 순서를 sort에 저장한다", async () => {
  show("/admin/faq/prod1", "/admin/faq/:type", <FaqEdit />);
  await screen.findByLabelText("제목");
  fireEvent.click(screen.getByText("테스트 순서 변경"));
  fireEvent.click(screen.getByRole("button", { name: "저장" }));
  await screen.findByRole("status");
  expect(tables.product_faq.find((item) => item.id === 1).sort).toBe(2);
  expect(tables.product_faq.find((item) => item.id === 2).sort).toBe(1);
});

test("저장 실패 시 부분 저장 가능성을 안내하고 새로고침 전 재저장을 막는다", async () => {
  failInsert = true;
  jest.spyOn(console, "error").mockImplementation(() => {});
  show("/admin/faq/prod1", "/admin/faq/:type", <FaqEdit />);
  await screen.findByLabelText("제목");
  fireEvent.click(screen.getByText("+ 항목 추가"));
  fireEvent.change(screen.getAllByLabelText("질문")[2], { target: { value: "새 질문" } });
  fireEvent.change(screen.getAllByLabelText("답변")[2], { target: { value: "새 답변" } });
  fireEvent.click(screen.getByRole("button", { name: "저장" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("일부 변경사항은 이미 저장되었을 수 있습니다");
  expect(screen.getByRole("button", { name: "저장" })).toBeDisabled();
  expect(writes.filter((write) => write.action === "insert")).toHaveLength(1);
  console.error.mockRestore();
});
