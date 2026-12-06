import { type CalculateMetadataFunction, Composition } from "remotion";

import "./brand";
import { FPS, loadVideoData } from "./data";
import { Promo, promoFrames, type Props, Teaser, teaserFrames } from "./Video";

const promoMetadata: CalculateMetadataFunction<Props> = async () => {
  const data = await loadVideoData();
  return { durationInFrames: promoFrames(data), props: { data } };
};

const teaserMetadata: CalculateMetadataFunction<Props> = async () => {
  const data = await loadVideoData();
  return { durationInFrames: teaserFrames(data), props: { data } };
};

const defaultProps: Props = { data: null };

export function Root() {
  return (
    <>
      <Composition
        id="main"
        component={Promo}
        width={1920}
        height={1080}
        fps={FPS}
        durationInFrames={FPS}
        defaultProps={defaultProps}
        calculateMetadata={promoMetadata}
      />
      <Composition
        id="vertical"
        component={Promo}
        width={1080}
        height={1920}
        fps={FPS}
        durationInFrames={FPS}
        defaultProps={defaultProps}
        calculateMetadata={promoMetadata}
      />
      <Composition
        id="teaser"
        component={Teaser}
        width={1920}
        height={1080}
        fps={FPS}
        durationInFrames={FPS}
        defaultProps={defaultProps}
        calculateMetadata={teaserMetadata}
      />
    </>
  );
}
