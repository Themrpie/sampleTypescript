import { ROUTES } from "@/constants/routes";
import { DEFAULT_CORRECTIONS } from "@/constants/studies";
import { useAppDispatch } from "@/redux/hooks";
import React from "react";
import { useNavigate } from "react-router-dom";
import { Item } from "../schemas/generateDescriptionForm";
import {
  useGenerateDescriptionMutation,
  useUpdateDescriptionMutation,
  useUpdateItemDescriptionMutation,
} from "../slices/studioApi";
import { useUpdateStudyMutation } from "../slices/studioGraphql";
import { setErrorStudy } from "../slices/studioSlice";
import useStepDescriptionForm from "./useStepDescriptionForm";
import useGetStudy from "./useGetStudy";
import { getStepRoute } from "../slices/route";

const useStepDescription = () => {
  const initialize = React.useRef(false);
  const dispatch = useAppDispatch();
  const [generateDescription] = useGenerateDescriptionMutation();
  const [updateDescription] = useUpdateDescriptionMutation();
  const [updateItemDescription] = useUpdateItemDescriptionMutation();
  const [updateStudy] = useUpdateStudyMutation({
    fixedCacheKey: "updateStudy",
  });
  const navigate = useNavigate();
  const [step, setStep] = React.useState("general");

  const { study, refetch } = useGetStudy();
  const form = useStepDescriptionForm(study);

  const { reset, setValue, watch, handleSubmit, trigger } = form;

  const general = watch("general") as Item;
  const items = watch("items") as Item[];
  const isLoading = general.status === "loading" || form.formState.isSubmitting;

  const onAccept = async () => {
    setValue(`${step as "general"}.status`, "approved");
    const nextIndex = items.findIndex((item) => item.status !== "approved");

    if (nextIndex !== -1) {
      setStep(`items.${nextIndex}`);
    } else if (general.status !== "approved") {
      setStep("general");
    }
    await updateStudy({
      id: study.id,
      descriptionStatus: general.status === "approved" ? "approved" : "pending",
      items: items.map((item) => ({
        name: item.name,
        description: item.description,
        status: item.status,
        corrections: item.corrections,
      })),
    }).unwrap();
    await trigger();
  };

  const updateItem = async (
    index: number,
    instructions: string,
  ): Promise<boolean> => {
    const item = items[index];
    setValue(`items.${index}.status`, "loading");
    await trigger();
    try {
      const data = await updateItemDescription({
        item,
        instructions,
        studyId: study.id,
      }).unwrap();

      if (!data) return false;
      const { item: updatedItem } = data;
      setValue(`items.${index}`, {
        status: "pending",
        name: updatedItem.name,
        description: updatedItem.description,
        corrections: Math.max(0, item.corrections - 1),
      });
      return true;
    } catch (error) {
      setValue(`items.${index}.status`, "pending");
      if (typeof error === "string") {
        setValue(`items.${index}.description`, error);
      }
      return false;
    }
  };
  const updateGeneral = async (instructions: string): Promise<boolean> => {
    try {
      setValue("general.status", "loading");
      await trigger();
      const data = await updateDescription({
        current_general_description: general.description,
        proposed_modification: instructions,
        current_items: items.map((item) => ({
          name: item.name,
          description: item.description,
          status: item.status,
        })),
        studyId: study.id,
      }).unwrap();
      if (!data) return false;
      const { updated_general_description, items: updated_items } = data;
      setValue("general.description", updated_general_description);
      setValue("general.status", "pending");
      setValue("general.corrections", Math.max(0, general.corrections - 1));
      setValue(
        "items",
        updated_items.map((item) => ({
          ...item,
          status: "pending",
          corrections: DEFAULT_CORRECTIONS,
        })),
      );
      await trigger();
      return true;
    } catch (error) {
      setValue("general.status", "pending");
      if (typeof error === "string") {
        setValue("general.description", error);
      }
      return false;
    }
  };

  const onSubmit = handleSubmit(async () => {
    try {
      if (study.status === "step2") {
        await updateStudy({
          id: study.id,
          status: "step3",
        }).unwrap();
      }
      navigate(getStepRoute({ ...study, status: "step3" }));
    } catch (error) {
      console.error("Error al actualizar el estudio:", error);
    }
  });

  React.useEffect(() => {
    trigger();
  }, [trigger]);

  React.useEffect(() => {
    if (initialize.current) return;
    initialize.current = true;
    if (!study.description && study.files && study.files?.length > 0) {
      setValue("general.status", "loading");
      setValue("general.name", "Generando descripción...");
      generateDescription({
        keys: study.files as string[],
        studyId: study.id,
      })
        .unwrap()
        .then(async (data) => {
          if (!data) return;
          const { general_description, items, error } = data;
          if (error) {
            dispatch(setErrorStudy(error));
            await updateStudy({
              id: study.id,
              files: [],
              description: general_description,
              items: [],
              status: "step1",
            }).unwrap();
            await refetch().unwrap();
            navigate(ROUTES.STUDY_LITE.STEP1.replace(":studyId", study.id));
            return;
          }
          reset({
            general: {
              description: general_description,
              status: "pending",
              name: "Descripción general",
              corrections: DEFAULT_CORRECTIONS,
            },
            items: items.map((item) => ({
              ...item,
              corrections: DEFAULT_CORRECTIONS,
              status: "pending",
            })),
          });
        })
        .catch((error) => {
          setValue("general.status", "pending");
          setValue("general.description", error);
        });
    }
  }, [
    dispatch,
    navigate,
    generateDescription,
    reset,
    setValue,
    updateStudy,
    study.description,
    study.files,
    study.items,
    study.id,
    refetch,
  ]);

  return {
    study,
    form,
    step,
    setStep,
    general,
    items,
    isLoading,
    onAccept,
    updateItem,
    updateGeneral,
    onSubmit,
  };
};

export default useStepDescription;
