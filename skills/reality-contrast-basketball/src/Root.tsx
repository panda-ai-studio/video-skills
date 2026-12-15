import React from 'react';
import { Composition, Still } from 'remotion';
import { DEFAULT_BASKETBALL_CONFIG } from './config';
import { RC_FPS, RC_TOTAL_FRAMES } from './sim';
import { RealityContrastCover, RealityContrastVideo } from './Video';

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="RealityContrastVideo"
        component={RealityContrastVideo}
        fps={RC_FPS}
        width={1080}
        height={1920}
        durationInFrames={RC_TOTAL_FRAMES}
        defaultProps={{ config: DEFAULT_BASKETBALL_CONFIG }}
      />
      <Still
        id="RealityContrastCover"
        component={RealityContrastCover}
        width={1080}
        height={1440}
        defaultProps={{ config: DEFAULT_BASKETBALL_CONFIG }}
      />
    </>
  );
};
