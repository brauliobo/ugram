import {useLimits} from '@stores/sessionConfig';

export const useCreatePollLimits = () => {
  const limits = useLimits();
  return {
    maxOptions: () => limits().pollAnswers,
    countriesMax: () => limits().pollCountries,
    closePeriodMax: () => limits().pollClosePeriod,
    maxQuestionLength: () => 255,
    maxOptionLength: () => 100,
    maxDescriptionLength: () => limits().captionLength,
    maxExplanationLength: () => 200
  };
};
