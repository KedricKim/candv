import React, { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import MetaTag from "../../SEOMetaTag";

const ProductFaq = () => {
  const { search } = useLocation();
  const target = new URLSearchParams(search).get("target");
  const [state, setState] = useState({ loading: true, error: "", info: null, items: [] });

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!target) {
        setState({ loading: false, error: "제품 분류가 지정되지 않았습니다.", info: null, items: [] });
        return;
      }
      setState({ loading: true, error: "", info: null, items: [] });
      const [info, items] = await Promise.all([
        supabase.from("faq_list").select("title, description").eq("type", target).maybeSingle(),
        supabase.from("product_faq").select("id, question, answer, sort").eq("type", target).order("sort", { ascending: true }).order("id", { ascending: true }),
      ]);
      if (!active) return;
      if (info.error || items.error) {
        console.error("FAQ 조회 오류:", info.error || items.error);
        setState({ loading: false, error: "FAQ를 불러오지 못했습니다. 다시 시도해 주세요.", info: null, items: [] });
        return;
      }
      setState({ loading: false, error: "", info: info.data, items: items.data });
    };
    load();
    return () => { active = false; };
  }, [target]);

  return (
    <>
      <MetaTag title={state.info ? `${state.info.title} | 씨앤브이` : "FAQ | 씨앤브이"} desc={state.info?.description} />
      <div className="mx-auto w-full max-w-[900px] px-5 pb-12 text-left">
        {state.loading ? (
          <p>FAQ를 불러오는 중입니다...</p>
        ) : state.error ? (
          <p role="alert" className="text-red-600">{state.error}</p>
        ) : !state.info ? (
          <p>해당 제품의 FAQ가 없습니다.</p>
        ) : (
          <>
            <h1 className="border-l-[5px] border-green-600 pl-4 text-3xl font-bold text-gray-700">{state.info.title}</h1>
            <p className="mt-6 whitespace-pre-line font-semibold text-gray-700">{state.info.description}</p>
            <img
              src={`/product/${encodeURIComponent(target)}.png`}
              alt={state.info.title}
              className="mx-auto my-6 max-h-[250px] max-w-full object-contain"
              onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = "/noimage.png"; }}
            />
            {state.items.length === 0 ? (
              <p>등록된 질문이 없습니다.</p>
            ) : state.items.map((item) => (
              <section key={item.id} className="mb-8">
                <h2 className="bg-gradient-to-t from-green-300 to-transparent px-1 text-lg font-bold text-gray-700 whitespace-pre-line">Q : {item.question}</h2>
                <p className="mt-4 whitespace-pre-line">A : {item.answer}</p>
              </section>
            ))}
          </>
        )}
        {target && <Link className="mt-6 inline-block text-blue-600 hover:underline" to={`/product/list?target=${encodeURIComponent(target)}`}>제품 목록으로</Link>}
      </div>
    </>
  );
};

export default ProductFaq;
