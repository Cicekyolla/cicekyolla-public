import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getBlogPostBySlug } from "@/lib/blog";
import { absoluteUrl, indexRobots } from "@/lib/site-config";
import { titleForTemplate } from "@/lib/titleBrand";
import { fetchAllLocaleBlogDocs } from "@/lib/global/blog";
import { trBlogPostFamily } from "@/lib/global/blogCore";
// BLOG EK ALANLAR (ADDITIVE, 29 Kas 2026): etiketler, kapak ALT, FAQPage, ürün kartı. Alanlar boşsa çıktı bugünküyle aynı.
import { loadBlogProductCards, resolveBlogTagLabels } from "@/lib/blogProducts";
import { BlogArticleView } from "@/components/blog/BlogArticleView";
type Props={params:{slug:string}};
// ISR (CPU olayı, 23 Eki 2026): generateStaticParams olmadan bu rota her istekte `private, no-store`
// ile çiziliyordu. Boş dizi = build'de üretim yok, ilk istekte üretilip 300 sn ISR (blog listesiyle aynı).
export const revalidate = 300;
export const dynamicParams = true;
export function generateStaticParams(): { slug: string }[] { return []; }
// GLOBAL BLOG MERKEZİ (ADDITIVE): yazının yayındaki dil karşılıkları varsa hreflang ailesi (tr + diller + x-default).
// Karşılık yoksa languages basılmaz → çıktı bugünküyle birebir aynı.
async function trLanguages(post:Awaited<ReturnType<typeof getBlogPostBySlug>>){if(!post)return null;try{return trBlogPostFamily(post,await fetchAllLocaleBlogDocs(),absoluteUrl);}catch{return null;}}
export async function generateMetadata({params}:Props):Promise<Metadata>{const post=await getBlogPostBySlug(params.slug);const languages=await trLanguages(post);return post?{title:titleForTemplate(post.seoTitle||post.title),description:post.metaDescription||post.excerpt,openGraph:{title:post.seoTitle||post.title,description:post.metaDescription||post.excerpt,images:post.image?[post.imageAlt?{url:post.image,alt:post.imageAlt}:post.image]:[],url:absoluteUrl(`/blog/${post.slug}`)},alternates:languages?{canonical:post.canonical||`/blog/${post.slug}`,languages}:{canonical:post.canonical||`/blog/${post.slug}`},robots:indexRobots(post.state==="unpublished"?"noindex":(post.indexState??"index"))}:{title:"Yazı bulunamadı",robots:indexRobots("noindex")};}
export default async function BlogDetail({params}:Props){const post=await getBlogPostBySlug(params.slug);if(!post)notFound();const productCards=await loadBlogProductCards(post.content);return <BlogArticleView post={await resolveBlogTagLabels(post)} productCards={productCards}/>}
