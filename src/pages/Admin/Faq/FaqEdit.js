import React, { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { DndContext, closestCenter, PointerSensor, KeyboardSensor, useSensor, useSensors } from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { supabase } from "../../../lib/supabase";
import { faqTypeLabel } from "../../../lib/faq";

const fieldClass = "w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 outline-none focus:border-blue-400 focus:bg-white";

const SortableFaq = ({ item, onChange, onRemove }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.key });
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={`mb-3 flex gap-3 rounded-xl border bg-white p-3 ${isDragging ? "border-blue-300 shadow-lg" : "border-gray-200"}`}>
      <button type="button" {...attributes} {...listeners} aria-label="질문 순서 변경" className="h-11 w-11 shrink-0 cursor-grab rounded-lg border border-gray-200 bg-gray-100 text-gray-500 active:cursor-grabbing">☰</button>
      <div className="min-w-0 flex-1 space-y-3">
        <label className="block text-sm font-semibold text-gray-700">질문
          <textarea className={`${fieldClass} mt-1 min-h-[44px]`} value={item.question} onChange={(event) => onChange(item.key, { question: event.target.value })} />
        </label>
        <label className="block text-sm font-semibold text-gray-700">답변
          <textarea className={`${fieldClass} mt-1 min-h-[100px]`} value={item.answer} onChange={(event) => onChange(item.key, { answer: event.target.value })} />
        </label>
      </div>
      <button type="button" onClick={() => onRemove(item.key)} className="h-11 shrink-0 rounded-lg border border-red-200 bg-red-50 px-3 text-sm font-semibold text-red-600 hover:bg-red-100">삭제</button>
    </div>
  );
};

const FaqEdit = () => {
  const { type } = useParams();
  const [info, setInfo] = useState(null);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [needsReload, setNeedsReload] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const baseline = useRef({ info: null, items: [] });
  const nextKey = useRef(0);
  const generation = useRef(0);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));

  useEffect(() => {
    let active = true;
    const currentGeneration = ++generation.current;
    const load = async () => {
      setLoading(true);
      setSaving(false);
      setError("");
      setNotice("");
      setNeedsReload(false);
      setInfo(null);
      setItems([]);
      const [infoResult, itemsResult] = await Promise.all([
        supabase.from("faq_list").select("id, title, description").eq("type", type).maybeSingle(),
        supabase.from("product_faq").select("id, question, answer, sort").eq("type", type).order("sort", { ascending: true }).order("id", { ascending: true }),
      ]);
      if (!active) return;
      if (infoResult.error || itemsResult.error) {
        console.error("FAQ 조회 오류:", infoResult.error || itemsResult.error);
        setError("FAQ를 불러오지 못했습니다. 다시 시도해 주세요.");
      } else if (!infoResult.data) {
        setError("이 제품군의 FAQ 제목과 설명이 등록되어 있지 않습니다. faq_list 데이터를 먼저 등록해 주세요.");
      } else {
        const loadedInfo = { ...infoResult.data, title: infoResult.data.title ?? "", description: infoResult.data.description ?? "" };
        const loadedItems = itemsResult.data.map((item) => ({ ...item, key: `saved-${item.id}`, question: item.question ?? "", answer: item.answer ?? "" }));
        baseline.current = { info: loadedInfo, items: loadedItems };
        setInfo(loadedInfo);
        setItems(loadedItems);
      }
      setLoading(false);
    };
    load();
    return () => {
      active = false;
      if (generation.current === currentGeneration) generation.current += 1;
    };
  }, [type]);

  const handleDragEnd = ({ active, over }) => {
    if (!over || active.id === over.id) return;
    setItems((previous) => {
      const from = previous.findIndex((item) => item.key === active.id);
      const to = previous.findIndex((item) => item.key === over.id);
      return from < 0 || to < 0 ? previous : arrayMove(previous, from, to);
    });
  };
  const changeItem = (key, patch) => setItems((previous) => previous.map((item) => item.key === key ? { ...item, ...patch } : item));

  const save = async () => {
    if (!info.title.trim() || items.some((item) => !item.question.trim() || !item.answer.trim())) {
      setError("제목과 모든 질문, 답변을 입력해 주세요.");
      return;
    }
    setSaving(true);
    setError("");
    setNotice("");
    const currentGeneration = generation.current;
    const isCurrent = () => generation.current === currentGeneration;
    try {
      if (info.title !== baseline.current.info.title || info.description !== baseline.current.info.description) {
        const { data, error: updateError } = await supabase.from("faq_list").update({ title: info.title, description: info.description }).eq("id", info.id).eq("type", type).select("id").maybeSingle();
        if (!isCurrent()) return;
        if (updateError || !data) throw new Error(`제목과 설명 저장 실패: ${updateError?.message || "수정된 항목이 없습니다."}`);
        baseline.current.info = { ...info };
      }
      const deleted = baseline.current.items.filter((item) => !items.some((current) => current.id === item.id));
      for (const item of deleted) {
        const { data, error: deleteError } = await supabase.from("product_faq").delete().eq("id", item.id).eq("type", type).select("id").maybeSingle();
        if (!isCurrent()) return;
        if (deleteError || !data) throw new Error(`질문 삭제 실패: ${deleteError?.message || "삭제된 항목이 없습니다."}`);
        baseline.current.items = baseline.current.items.filter((current) => current.id !== item.id);
      }
      for (let index = 0; index < items.length; index += 1) {
        const item = items[index];
        const payload = { question: item.question, answer: item.answer, sort: index + 1 };
        if (item.id == null) {
          const { data, error: insertError } = await supabase.from("product_faq").insert({ ...payload, type }).select("id").single();
          if (!isCurrent()) return;
          if (insertError || !data) throw new Error(`질문 추가 실패: ${insertError?.message || "추가된 항목이 없습니다."}`);
          const saved = { ...item, ...payload, id: data.id };
          baseline.current.items.push(saved);
          setItems((previous) => previous.map((current) => current.key === item.key ? saved : current));
        } else {
          const original = baseline.current.items.find((current) => current.id === item.id);
          if (original && original.question === payload.question && original.answer === payload.answer && original.sort === payload.sort) continue;
          const { data, error: updateError } = await supabase.from("product_faq").update(payload).eq("id", item.id).eq("type", type).select("id").maybeSingle();
          if (!isCurrent()) return;
          if (updateError || !data) throw new Error(`질문 저장 실패: ${updateError?.message || "수정된 항목이 없습니다."}`);
          const saved = { ...item, ...payload };
          baseline.current.items = baseline.current.items.map((current) => current.id === item.id ? saved : current);
        }
      }
      setNotice("저장했습니다.");
    } catch (saveError) {
      if (!isCurrent()) return;
      console.error("FAQ 저장 오류:", saveError);
      setNeedsReload(true);
      setError(`${saveError.message} 일부 변경사항은 이미 저장되었을 수 있습니다. 미저장 내용을 따로 복사한 뒤 페이지를 새로고침하여 저장 결과를 확인해 주세요.`);
    } finally {
      if (isCurrent()) setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-[900px] px-6 py-8 pb-32">
      <Link to="/admin/faq" className="text-sm text-blue-600 hover:underline">← FAQ 목록</Link>
      <h2 className="mb-4 mt-4 text-xl font-bold">{faqTypeLabel(type)} FAQ 관리</h2>
      {error && <p role="alert" className="mb-4 text-red-600">{error}</p>}
      {notice && <p role="status" className="mb-4 text-green-700">{notice}</p>}
      {loading ? <p>로딩중...</p> : info && (
        <fieldset disabled={saving}>
          <div className="mb-8 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
            <h3 className="mb-4 text-lg font-bold">FAQ 제목과 설명</h3>
            <label className="mb-4 block text-sm font-semibold">제목
              <input className={`${fieldClass} mt-1`} value={info.title} onChange={(event) => setInfo({ ...info, title: event.target.value })} />
            </label>
            <label className="block text-sm font-semibold">설명
              <textarea className={`${fieldClass} mt-1 min-h-[100px]`} value={info.description} onChange={(event) => setInfo({ ...info, description: event.target.value })} />
            </label>
          </div>
          <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
            <h3 className="mb-2 text-lg font-bold">질문과 답변</h3>
            <p className="mb-5 text-sm text-gray-500">항목을 추가하거나 삭제하고 드래그하여 순서를 변경할 수 있습니다.</p>
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
              <SortableContext items={items.map((item) => item.key)} strategy={verticalListSortingStrategy}>
                {items.map((item) => <SortableFaq key={item.key} item={item} onChange={changeItem} onRemove={(key) => setItems((previous) => previous.filter((current) => current.key !== key))} />)}
              </SortableContext>
            </DndContext>
            <button type="button" onClick={() => { nextKey.current += 1; setItems((previous) => [...previous, { key: `new-${nextKey.current}`, question: "", answer: "" }]); }} className="mt-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-100">+ 항목 추가</button>
          </div>
          <button type="button" onClick={save} disabled={needsReload} className="fixed bottom-8 right-8 z-10 h-[52px] min-w-[140px] rounded-full bg-blue-600 px-5 font-bold text-white shadow-lg disabled:opacity-70">{saving ? "저장중..." : "저장"}</button>
        </fieldset>
      )}
    </div>
  );
};

export default FaqEdit;
