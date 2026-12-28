import { Composition } from "remotion";
import { RealtorReel } from "./Reel.jsx";

export function RemotionRoot() {
  return (
    <Composition
      id="RealtorReelV2"
      component={RealtorReel}
      durationInFrames={930}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={{
        script: {
          hook: "Si pagas renta, deja de pensar que necesitas el veinte por ciento.",
          insight: "Un préstamo FHA puede empezar desde el tres punto cinco por ciento cuando calificas.",
          cta: "Guarda este video y comenta CASA.",
          keyword: "CASA",
          client: { igHandle: "localagent", county: "Maricopa County" }
        },
        captions: []
      }}
    />
  );
}
