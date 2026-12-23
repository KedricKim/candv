import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../../../lib/supabase";
import { FAQ_TYPES, faqTypeLabel } from "../../../lib/faq";

const PAGE_SIZE = 10;

const FaqList = () => {
  const [type, setType] = useState("");
  const [page, setPage] = useState(1);
  const [state, setState] = useState({ loading: true, error: "", items: [], total: 0 });

  useEffect(() => {
    let active = true;
    const load = async () => {
      setState((previous) => ({ ...previous, loading: true, error: "" }));
      let query = supabase.from("product_faq").select("id, type, question, answer, sort", { count: "exact" });
      if (type) query = query.eq("type", type);
      const { data, count, error } = await query
        .order("type", { ascending: true })
        .order("sort", { ascending: true })
        .order("id", { ascending: true })
        .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
      if (!active) return;
      if (error) {
        console.error("FAQ 목록 조회 오류:", error);
        setState({ loading: false, error: "FAQ 목록을 불러오지 못했습니다.", items: [], total: 0 });
      } else {
        setState({ loading: false, error: "", items: data, total: count });
      }
    };
    load();
    return () => { active = false; };
  }, [type, page]);

  const totalPages = Math.ceil(state.total / PAGE_SIZE);
  return (
    <div className="min-h-screen bg-gray-50 px-6 py-8">
      <section className="mx-auto max-w-[1400px] rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold text-gray-800">FAQ 목록</h2>
            <p className="mt-1 text-sm text-gray-500">질문을 선택하면 해당 제품군의 FAQ 전체를 편집합니다.</p>
          </div>
          <div className="text-sm text-gray-500">총 {state.total}건</div>
        </div>
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <label htmlFor="faq-type" className="text-sm font-semibold">제품군</label>
          <select id="faq-type" value={type} onChange={(event) => { setType(event.target.value); setPage(1); }} className="h-11 rounded-xl border border-gray-300 bg-white px-4">
            <option value="">전체</option>
            {FAQ_TYPES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
          {FAQ_TYPES.map((item) => (
            <Link key={item.value} to={`/admin/faq/${item.value}`} className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-100">
              {item.label} FAQ 편집
            </Link>
          ))}
        </div>
        {state.loading ? (
          <p className="py-16 text-center text-gray-500">데이터를 불러오는 중입니다...</p>
        ) : state.error ? (
          <p role="alert" className="py-8 text-center text-red-600">{state.error}</p>
        ) : state.items.length === 0 ? (
          <p className="py-16 text-center text-gray-500">데이터 없음</p>
        ) : (
          <>
            <div className="overflow-x-auto rounded-2xl border border-gray-200">
              <table className="w-full min-w-[700px] border-collapse text-sm">
                <thead className="bg-gray-100 text-gray-700">
                  <tr><th className="px-4 py-3">제품군</th><th className="px-4 py-3">순서</th><th className="px-4 py-3 text-left">질문</th><th className="px-4 py-3 text-left">답변</th></tr>
                </thead>
                <tbody>
                  {state.items.map((item) => (
                    <tr key={item.id} className="border-t border-gray-100 hover:bg-blue-50">
                      <td className="px-4 py-3 text-center">{faqTypeLabel(item.type)}</td>
                      <td className="px-4 py-3 text-center">{item.sort}</td>
                      <td className="px-4 py-3"><Link className="font-medium text-blue-600 hover:underline" to={`/admin/faq/${encodeURIComponent(item.type)}`}>{item.question}</Link></td>
                      <td className="max-w-[420px] truncate px-4 py-3">{item.answer}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-6 flex items-center justify-center gap-3">
              <button type="button" disabled={page === 1} onClick={() => setPage((value) => value - 1)} className="rounded-lg border px-3 py-2 disabled:text-gray-300">이전</button>
              <span>{page} / {totalPages}</span>
              <button type="button" disabled={page >= totalPages} onClick={() => setPage((value) => value + 1)} className="rounded-lg border px-3 py-2 disabled:text-gray-300">다음</button>
            </div>
          </>
        )}
      </section>
    </div>
  );
};

export default FaqList;
