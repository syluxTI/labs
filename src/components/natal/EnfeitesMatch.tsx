import { Bengalas, Gorro, NeveNoTopo } from "./EnfeitesCard";
import { FestaoCanto, FestaoCantoFundo } from "./FestaoCanto";

export function EnfeitesMatch() {
  return (
    <>
      <FestaoCantoFundo largura={182} />
      <NeveNoTopo />
      <FestaoCanto largura={182} />
      <Gorro />
      <Bengalas />
    </>
  );
}
