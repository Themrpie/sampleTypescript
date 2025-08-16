import { ROUTES } from "@/constants/routes";
import { zodResolver } from "@hookform/resolvers/zod";
import { GraphQLResult } from "aws-amplify/api";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import {
  startStudyFormSchema,
  StartStudyFormValues,
} from "../schemas/startStudyForm";
import { useCreateStudyMutation } from "../slices/studioGraphql";

const useStartStudies = () => {
  const navigate = useNavigate();
  const [createStudyApi] = useCreateStudyMutation();
  const form = useForm<StartStudyFormValues>({
    resolver: zodResolver(startStudyFormSchema),
    defaultValues: {
      title: "",
    },
  });
  const { setError } = form;

  const onSubmit = async (values: StartStudyFormValues) => {
    const title = values.title;

    try {
      const { createStudy } = await createStudyApi({
        title,
        studyType: values.studyType,
      }).unwrap();
      const studyType =
        values.studyType === "lite" ? "STUDY_LITE" : "STUDY_FULL";
      navigate(ROUTES[studyType].STEP1.replace(":studyId", createStudy!.id));
    } catch (error) {
      if ("errors" in (error as object)) {
        const graphqlError = error as GraphQLResult;
        const errorMessage =
          graphqlError.errors?.[0]?.message || "Error al crear el estudio.";
        setError("title", {
          type: "custom",
          message: errorMessage,
        });
      } else {
        setError("title", {
          type: "custom",
          message: "Error al crear el estudio. Por favor, inténtalo de nuevo.",
        });
      }
    }
  };

  return { form, onSubmit };
};

export default useStartStudies;
