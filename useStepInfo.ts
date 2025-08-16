import { zodResolver } from "@hookform/resolvers/zod";
import isEqual from "lodash/isEqual";
import React from "react";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import { predefinedQuestions, steps, Sections } from "../data/info";
import {
  AddressesInfoFormValues,
  ExtraInfoFormValues,
  infoSchema,
  InfoSchemaValues,
  PackagingInfoFormValues,
  StepsValues,
} from "../schemas/infoForm";
import { getStepRoute } from "../slices/route";
import { useUpdateStudyMutation } from "../slices/studioGraphql";
import { useExtraInfoQuestionsMutation } from "../slices/studioApi";
import useGetStudy from "./useGetStudy";
import { ExtraInfoQuestion, ExtraInfoQuestions } from "../types/extraInfo";
import useAnalysis from "./useAnalysis";
import { buildDescription } from "@/lib/utils";

const useStepInfo = () => {
  const navigate = useNavigate();
  const { study, refetch } = useGetStudy();
  const [updateStudy] = useUpdateStudyMutation();
  const [extraInfoQuestions, { isLoading: isQuestionsLoading }] =
    useExtraInfoQuestionsMutation();
  const form = useForm<InfoSchemaValues>({
    resolver: zodResolver(infoSchema),
    defaultValues: {
      productInfo: {
        name: "",
        modelNumber: "",
        extraQuestions: [],
        ...study.productInfo,
      },
      countries: {
        countries: (study.countries as string[]) || [],
        extraQuestions: [],
      },
      packagingInfo: {
        materials: [],
        plasticTypes: [],
        extraQuestions: [],
        ...(study.packagingInfo as Partial<PackagingInfoFormValues>),
      },
      addressesInfo: {
        manufacturerAddress: {
          fullAddress: "",
          countryCode: "",
          lat: undefined,
          lng: undefined,
          additionalInfo: "",
        },
        storageOptions: [],
        storageAddresses: [],
        extraQuestions: [],
        ...(study.addressesInfo as Partial<AddressesInfoFormValues>),
      },
      extraInfo: {
        info: [],
        answered: false,
        fetched: false,
        error: {
          error: false,
          message: "",
          code: "",
        },
        ...(study.extraInfo as Partial<ExtraInfoFormValues>),
      },
    },
  });

  const [step, setStep] = React.useState<StepsValues>("productInfo");
  const errors = React.useMemo(() => {
    const parsed = infoSchema.safeParse({
      productInfo: {
        name: study.productInfo?.name || "",
        modelNumber: study.productInfo?.modelNumber || "",
        extraQuestions:
          study.extraInfo?.info?.filter((q) => {
            const questionData = predefinedQuestions.find(
              (pq) => pq.id === q?.question
            );
            return questionData?.section === Sections.PRODUCT_INFO;
          }) || [],
      },
      countries: {
        countries: study.countries || [],
        extraQuestions:
          study.extraInfo?.info?.filter((q) => {
            const questionData = predefinedQuestions.find(
              (pq) => pq.id === q?.question
            );
            return questionData?.section === Sections.COUNTRIES;
          }) || [],
      },
      packagingInfo: {
        materials: study.packagingInfo?.materials || [],
        plasticTypes: study.packagingInfo?.plasticTypes || [],
        extraQuestions:
          study.extraInfo?.info?.filter((q) => {
            const questionData = predefinedQuestions.find(
              (pq) => pq.id === q?.question
            );
            return questionData?.section === Sections.PACKAGING_INFO;
          }) || [],
      },
      addressesInfo: {
        manufacturerAddress: study.addressesInfo?.manufacturerAddress || {
          fullAddress: "",
          countryCode: "",
          lat: undefined,
          lng: undefined,
          additionalInfo: "",
        },
        storageOptions: study.addressesInfo?.storageOptions || [],
        storageAddresses: study.addressesInfo?.storageAddresses || [],
        extraQuestions:
          study.extraInfo?.info?.filter((q) => {
            const questionData = predefinedQuestions.find(
              (pq) => pq.id === q?.question
            );
            return questionData?.section === Sections.ADDRESSES_INFO;
          }) || [],
      },
      extraInfo: study.extraInfo || {
        info: [],
        answered: false,
        fetched: false,
        error: {
          error: false,
          message: "",
          code: "",
        },
      },
    });
    return parsed.error?.formErrors.fieldErrors || {};
  }, [study]);

  const { loading: directivesLoading } = useAnalysis();

  // questions_ids
  const [questions, setQuestions] = React.useState<ExtraInfoQuestion[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    if (
      directivesLoading ||
      !study?.directives ||
      !study?.description ||
      study.directives.length === 0
    ) {
      return;
    }

    refetch();

    if (study.extraInfo?.fetched && !study.extraInfo?.error?.error) {
      const loadedQuestions =
        study?.extraInfo?.info
          ?.map((question) => {
            const exists = predefinedQuestions.find(
              (q) => q.id === question?.question
            );
            if (!exists) return null;
            return {
              id: exists.id,
              question: exists.question,
              type: exists.type,
              options: exists.options,
              answer: question?.answer,
              section: exists.section,
            } as ExtraInfoQuestion;
          })
          .filter((q): q is ExtraInfoQuestion => q !== null) || [];

      setQuestions(loadedQuestions);

      if (loadedQuestions.length > 0) {
        const questionsBySection = loadedQuestions.reduce(
          (acc, question) => {
            const section = question.section;
            if (!acc[section]) {
              acc[section] = [];
            }
            acc[section].push({
              id: question.id,
              question: question.id,
              answer: question.answer || "",
            });
            return acc;
          },
          {} as Record<
            string,
            Array<{ id: string; question: ExtraInfoQuestions; answer: string }>
          >
        );

        Object.entries(questionsBySection).forEach(([section, questions]) => {
          if (section === Sections.PRODUCT_INFO) {
            form.setValue("productInfo.extraQuestions", questions);
          } else if (section === Sections.COUNTRIES) {
            form.setValue("countries.extraQuestions", questions);
          } else if (section === Sections.PACKAGING_INFO) {
            form.setValue("packagingInfo.extraQuestions", questions);
          } else if (section === Sections.ADDRESSES_INFO) {
            form.setValue("addressesInfo.extraQuestions", questions);
          }
        });

        form.setValue("extraInfo", {
          info: [],
          answered: study.extraInfo?.answered || true,
          fetched: study.extraInfo?.fetched || true,
          error: study.extraInfo?.error || {
            error: false,
            message: "",
            code: "",
          },
        });
      }

      setLoading(false);
      return;
    }

    if (study.extraInfo?.error) {
      setError(study.extraInfo.error.message);
      setQuestions([]);
      setLoading(false);
      return;
    }

    const fetchQuestions = async () => {
      try {
        if (!study?.directives || !study?.description) return;

        const body = {
          directives: study.directives,
          product_description: buildDescription(study),
        };

        const response = await extraInfoQuestions(body).unwrap();

        if (response.status && response.status === "no_action_required") {
          setQuestions([]);
          setLoading(false);
          updateStudy({
            id: study.id,
            extraInfo: {
              info: [],
              error: {
                error: false,
                message: "",
                code: "",
              },
              answered: true,
              fetched: true,
            },
          });
          return;
        }

        if (response.questions_id.length > 0) {
          const questions = response.questions_id.map((question) => {
            const questionData: ExtraInfoQuestion | undefined =
              predefinedQuestions.find((q) => q.id === question);
            return {
              id: questionData?.id as ExtraInfoQuestions,
              question: questionData?.question || "",
              type: questionData?.type || "text",
              options: questionData?.options || [],
              placeholder: questionData?.placeholder || "",
              section: questionData?.section || Sections.PRODUCT_INFO,
            };
          });

          setQuestions(questions || []);

          if (questions.length > 0) {
            const questionsBySection = questions.reduce(
              (acc, question) => {
                const section = question.section;
                if (!acc[section]) {
                  acc[section] = [];
                }
                acc[section].push({
                  id: question.id,
                  question: question.id,
                  answer: "",
                });
                return acc;
              },
              {} as Record<
                string,
                Array<{
                  id: string;
                  question: ExtraInfoQuestions;
                  answer: string;
                }>
              >
            );

            Object.entries(questionsBySection).forEach(
              ([section, questions]) => {
                if (section === Sections.PRODUCT_INFO) {
                  form.setValue("productInfo.extraQuestions", questions);
                } else if (section === Sections.COUNTRIES) {
                  form.setValue("countries.extraQuestions", questions);
                } else if (section === Sections.PACKAGING_INFO) {
                  form.setValue("packagingInfo.extraQuestions", questions);
                } else if (section === Sections.ADDRESSES_INFO) {
                  form.setValue("addressesInfo.extraQuestions", questions);
                }
              }
            );

            form.setValue("extraInfo", {
              info: [],
              answered: false,
              fetched: true,
              error: {
                error: false,
                message: "",
                code: "",
              },
            });
          }
        }

        if (response.error_code) {
          updateStudy({
            id: study.id,
            extraInfo: {
              info: [],
              error: {
                error: true,
                message:
                  response.error_message ||
                  "Error al obtener preguntas adicionales",
                code: response.error_code,
              },
              answered: false,
              fetched: true,
            },
          });

          setError(
            response.error_message || "Error al obtener preguntas adicionales"
          );

          setQuestions([]);
        }
      } catch (e: unknown) {
        console.error("Error fetching questions:", e);
        if (typeof e === "object" && e !== null && "data" in e) {
          setError(
            (e as { data?: { error_message?: string } })?.data?.error_message ||
              "Error al obtener preguntas adicionales"
          );
        } else {
          setError("Error al obtener preguntas adicionales");
        }
        setQuestions([]);
      } finally {
        setLoading(false);
      }
    };

    fetchQuestions();
  }, [
    study?.directives,
    study?.description,
    study?.extraInfo?.fetched,
    study?.extraInfo?.error,
    directivesLoading,
  ]);

  const onNext = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const currentIndex = steps.indexOf(step);
    const currentStep = steps[currentIndex];

    const isValid = await form.trigger(steps[currentIndex]);

    if (!isValid) {
      return;
    }

    const values = form.getValues();

    if (values[currentStep]) {
      let updatedStudy: any = {
        id: study.id,
      };

      if (currentStep === Sections.PRODUCT_INFO) {
        updatedStudy.productInfo = {
          name: values.productInfo.name,
          modelNumber: values.productInfo.modelNumber,
        };
      } else if (currentStep === Sections.COUNTRIES) {
        updatedStudy.countries = values.countries.countries;
      } else if (currentStep === Sections.PACKAGING_INFO) {
        updatedStudy.packagingInfo = {
          materials: values.packagingInfo.materials,
          plasticTypes: values.packagingInfo.plasticTypes,
        };
      } else if (currentStep === Sections.ADDRESSES_INFO) {
        updatedStudy.addressesInfo = {
          manufacturerAddress: values.addressesInfo.manufacturerAddress,
          storageOptions: values.addressesInfo.storageOptions,
          storageAddresses: values.addressesInfo.storageAddresses,
        };
      }

      try {
        form.control._disableForm(true);
        const currentStudyValue = study[currentStep];
        if (!isEqual(currentStudyValue, updatedStudy[currentStep])) {
          console.log("Updating study:", updatedStudy);
          console.log("Current study:", study);
          const result = await updateStudy(updatedStudy).unwrap();
          console.log("Result:", result);
        }
      } catch (error) {
        console.error("Error updating study:", error);
        return;
      } finally {
        form.control._disableForm(false);
      }
    }

    if (currentIndex < steps.length - 1) {
      setStep(steps[currentIndex + 1]);
    }
  };

  const onSubmit = form.handleSubmit(async (data) => {
    try {
      const allExtraQuestions = [
        ...(data.productInfo.extraQuestions || []),
        ...(data.countries.extraQuestions || []),
        ...(data.packagingInfo.extraQuestions || []),
        ...(data.addressesInfo.extraQuestions || []),
      ];

      const updatedStudy = {
        id: study.id,
        productInfo: {
          name: data.productInfo.name,
          modelNumber: data.productInfo.modelNumber,
        },
        countries: data.countries.countries,
        packagingInfo: {
          materials: data.packagingInfo.materials,
          plasticTypes: data.packagingInfo.plasticTypes,
        },
        addressesInfo: {
          manufacturerAddress: data.addressesInfo.manufacturerAddress,
          storageOptions: data.addressesInfo.storageOptions,
          storageAddresses: data.addressesInfo.storageAddresses,
        },
        extraInfo: {
          info: allExtraQuestions,
          answered: allExtraQuestions.every((q) => q.answer.trim() !== ""),
          fetched: true,
          error: {
            error: false,
            message: "",
            code: "",
          },
        },
        status: "step5",
      };
      await updateStudy(updatedStudy).unwrap();
      navigate(getStepRoute({ ...study, status: "step5" }));
    } catch (error) {
      console.error("Error updating study:", error);
      return;
    }
  });

  return {
    errors,
    form,
    step,
    setStep,
    onNext,
    onSubmit,
    questions,
    error,
    setError,
    loading: loading || isQuestionsLoading,
    directivesLoading,
  };
};

export default useStepInfo;
