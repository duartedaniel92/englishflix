import Image from "next/image";

/** Imagem 16:9 de vídeo ou temporada; sem ela, um bloco cinza do mesmo tamanho. Decorativa: o título está sempre ao lado. */
export function Thumbnail({ src, eager = false }: { src: string | null; eager?: boolean }) {
  if (!src) return <div className="aspect-video w-full rounded-md bg-muted" />;
  return (
    <Image
      src={src}
      alt=""
      width={320}
      height={180}
      unoptimized
      loading={eager ? "eager" : "lazy"}
      // O next/image põe color: transparent no style, e a CSP barra todo style embutido (um erro no console por imagem).
      // Vazio, o React não escreve o atributo; undefined não serve: some na passagem do servidor para o cliente.
      style={{ color: "" }}
      className="aspect-video w-full rounded-md object-cover"
    />
  );
}
