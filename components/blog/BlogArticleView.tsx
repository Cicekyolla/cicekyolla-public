/**
 * §Blog yazı görünümü — TR blog detay sayfasının gövdesi (29 Kas 2026).
 *
 * Bu işaretleme app/blog/[slug]/page.tsx içinden BİREBİR taşındı (tek satır, değiştirilmeden):
 * yayındaki sayfa ile taslak önizleme (/onizleme/blog/[slug]) AYNI görünümü çizsin, ikinci bir
 * şablon oluşmasın diye. Yayındaki sayfanın HTML çıktısı taşımadan önce/sonra aynıdır.
 */
import Link from "next/link";
import { ArrowLeft, Clock3 } from "lucide-react";
import { safeJsonLd } from "@/lib/jsonLdSafe";
import { BlogContent } from "@/components/blog/BlogContent";
import { absoluteUrl } from "@/lib/site-config";
import { blogPostFaqJsonLd } from "@/lib/blogFaq";
import { BlogTags, BlogProductCard } from "@/components/blog/BlogExtras";
import type { BlogPost } from "@/components/blog/BlogExperience";
import type { CardProduct } from "@/lib/api";
import { BlogTracker } from "@/components/blog/BlogTracking";

export function BlogArticleView({post,productCards}:{post:BlogPost;productCards:Record<string,CardProduct>}){const schema={"@context":"https://schema.org","@type":"BlogPosting",headline:post.title,description:post.excerpt,image:post.image.startsWith("http")?post.image:absoluteUrl(post.image),author:{"@type":"Organization",name:"ÇiçekYolla"},publisher:{"@type":"Organization",name:"ÇiçekYolla"},mainEntityOfPage:absoluteUrl(`/blog/${post.slug}`)};const faqSchema=blogPostFaqJsonLd(post);return <main className="bg-[#fbfafd]"><BlogTracker products={Object.fromEntries(Object.entries(productCards).map(([k,c])=>[k,{id:c.id,name:c.name,slug:c.slug}]))}/><script type="application/ld+json" dangerouslySetInnerHTML={{__html:safeJsonLd(schema)}}/>{faqSchema?<script type="application/ld+json" dangerouslySetInnerHTML={{__html:safeJsonLd(faqSchema)}}/>:null}<article><header className="mx-auto max-w-[1050px] px-6 pb-12 pt-20 text-center"><Link href="/blog" className="inline-flex items-center gap-2 text-sm font-bold text-[#8b5cf6]"><ArrowLeft className="h-4 w-4"/>Bloga Dön</Link><p className="mt-10 text-xs font-bold uppercase tracking-[.22em] text-[#8b5cf6]">{post.category}</p><h1 className="mx-auto mt-5 max-w-4xl font-serif text-5xl font-semibold leading-[1.05] text-[#160d22] md:text-6xl">{post.title}</h1><div className="mt-6 flex items-center justify-center gap-2 text-sm text-[#9a91a5]"><Clock3 className="h-4 w-4"/>6 dk okuma · ÇiçekYolla Editör</div></header><div className="mx-auto max-w-[1180px] px-6"><div className="aspect-[16/8] overflow-hidden rounded-[30px] bg-[#f2eef6]"><img src={post.image} alt={post.imageAlt||post.title} className="h-full w-full object-cover"/></div></div><div className="mx-auto max-w-[760px] px-6 py-16"><p className="mb-10 text-xl font-medium leading-8 text-[#4f465a]">{post.excerpt}</p><BlogContent content={post.content} fallback={post.excerpt} productSlot={(slug)=>productCards[slug]?<BlogProductCard product={productCards[slug]}/>:null}/><BlogTags tags={post.tags}/><div className="mt-14 rounded-[24px] bg-gradient-to-r from-[#5b21b6] to-[#9333ea] p-8 text-white"><h2 className="font-serif text-3xl font-semibold">Duygunuzu Çiçeklerle Anlatın</h2><p className="mt-3 text-[#e9d5ff]">Usta floristlerin hazırladığı premium aranjmanları keşfedin.</p><Link href="/kategori/cicekler" className="mt-6 inline-flex rounded-full bg-white px-6 py-3 font-bold text-[#7c3aed]">Çiçekleri İncele</Link></div></div></article></main>}
