import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import { CreateBrandProfileInput, CreateCompanyProfileInput } from "@/API";
import Brand2Icon from "@/components/icons/Brand2";
import Building2Icon from "@/components/icons/Building2";
import User2Icon from "@/components/icons/User2";
import { eu_countries_list } from "@/features/profiles/data/countries";
import {
  BRAND_DEFAULT_VALUES,
  COMPANY_DEFAULT_VALUES,
  RESPONSIBLE_DEFAULT_VALUES,
} from "@/features/profiles/data/default-values";
import { useCrudProfile } from "@/features/profiles/hooks/useCrudProfile";
import { brandProfileSchema } from "@/features/profiles/schemas/brandProfileSchema";
import { companyProfileSchema } from "@/features/profiles/schemas/companyProfileSchema";
import { responsibleProfileSchema } from "@/features/profiles/schemas/responsibleProfileSchema";
import {
  useCreateBrandProfileMutation,
  useListBrandProfilesQuery,
} from "@/features/profiles/slices/brandProfileGraphql";
import {
  useCreateCompanyProfileMutation,
  useListCompanyProfilesQuery,
} from "@/features/profiles/slices/companyprofileGraphql";
import {
  useCreateResponsibleProfileMutation,
  useListResponsibleProfilesQuery,
} from "@/features/profiles/slices/responsibleProfileGraphql";
import { transformBeforeSaveProfile } from "@/features/profiles/utils/save";
import React from "react";
import { useNavigate } from "react-router-dom";
import { Option } from "../components/ProfileAutocomplete";
import { profilesSchema, ProfilesSchemaValues } from "../schemas/profilesForm";
import { getStepRoute } from "../slices/route";
import { useUpdateStudyMutation } from "../slices/studioGraphql";
import useGetStudy from "./useGetStudy";

const useStepProfile = () => {
  const navigate = useNavigate();
  const { study } = useGetStudy();
  const form = useForm<ProfilesSchemaValues>({
    resolver: zodResolver(profilesSchema),
    defaultValues: {
      companyProfileStudiesId: study?.companyProfileStudiesId || undefined,
      brandProfileStudiesId: study?.brandProfileStudiesId || undefined,
      responsibleProfileStudiesId:
        study?.responsibleProfileStudiesId || undefined,
    },
  });
  const [updateStudy] = useUpdateStudyMutation();
  const [isCompanyNotInEuCountries, setIsCompanyNotInEuCountries] =
    React.useState(true);
  const [createCompany] = useCreateCompanyProfileMutation();
  const [createBrand] = useCreateBrandProfileMutation();
  const [createResponsible] = useCreateResponsibleProfileMutation();
  const companyCrud = useCrudProfile({
    schema: companyProfileSchema,
    defaultValues: COMPANY_DEFAULT_VALUES,
    transformBeforeSave: async (data) =>
      transformBeforeSaveProfile(data, "companyProfiles"),
    mutations: {
      create: async (data) => {
        await createCompany(data as CreateCompanyProfileInput).unwrap();
        if (data.id) {
          form.setValue("companyProfileStudiesId", data.id);
        }
      },
    },
  });
  const brandCrud = useCrudProfile({
    schema: brandProfileSchema,
    defaultValues: BRAND_DEFAULT_VALUES,
    transformBeforeSave: async (data) =>
      transformBeforeSaveProfile(data, "brandProfiles"),
    mutations: {
      create: async (data) => {
        await createBrand(data as CreateBrandProfileInput).unwrap();
        if (data.id) {
          form.setValue("brandProfileStudiesId", data.id);
        }
      },
    },
  });
  const responsibleCrud = useCrudProfile({
    schema: responsibleProfileSchema,
    defaultValues: RESPONSIBLE_DEFAULT_VALUES,
    mutations: {
      create: async (data) => {
        await createResponsible(data).unwrap();
        if (data.id) {
          form.setValue("responsibleProfileStudiesId", data.id);
        }
      },
    },
  });

  const { data: companyProfiles, isLoading: isLoadingCompanyProfiles } =
    useListCompanyProfilesQuery();
  const { data: brandProfiles, isLoading: isLoadingBrandProfiles } =
    useListBrandProfilesQuery();
  const { data: responsibleProfiles, isLoading: isLoadingResponsibleProfiles } =
    useListResponsibleProfilesQuery();

  const onChangeCompany = (option: Option) => {
    const selectedCompany = companyProfiles?.find(
      (profile) => profile.id === option.value,
    );
    const isInEuCountries = eu_countries_list.some(
      (country) => country.code === selectedCompany?.address?.countryCode,
    );
    if (!isInEuCountries) {
      setIsCompanyNotInEuCountries(false);
      form.setValue("responsibleProfileStudiesId", "");
      form.clearErrors("responsibleProfileStudiesId");
    } else {
      setIsCompanyNotInEuCountries(true);
    }
    form.setValue("companyProfileStudiesId", option.value);
    form.trigger("companyProfileStudiesId");
  };

  const profiles = React.useMemo(() => {
    const _profiles = [
      {
        name: "companyProfileStudiesId" as const,
        label: "Empresa",
        placeholder: "Selecciona una empresa",
        icon: Building2Icon,
        required: true,
        isLoading: isLoadingCompanyProfiles,
        options:
          companyProfiles?.map((profile) => ({
            value: profile.id,
            label: profile.name,
            description: profile.taxId,
            logo: profile.logo,
            address: profile.fiscalAddress,
          })) || [],
      },
      {
        name: "brandProfileStudiesId" as const,
        label: "Marca",
        placeholder: "Selecciona una marca",
        icon: Brand2Icon,
        required: false,
        isLoading: isLoadingBrandProfiles,
        options:
          brandProfiles?.map((profile) => ({
            value: profile.id,
            label: profile.name,
            description: profile.responsibleName,
            logo: profile.logo,
            address: null,
          })) || [],
      },
      {
        name: "responsibleProfileStudiesId" as const,
        label: "EP Rep",
        placeholder: "Selecciona un perfil",
        icon: User2Icon,
        required: false,
        isLoading: isLoadingResponsibleProfiles,
        options:
          responsibleProfiles?.map((profile) => ({
            value: profile.id,
            label: profile.name,
            description: profile.companyName,
            logo: "",
            address: null,
          })) || [],
      },
    ];

    if (isCompanyNotInEuCountries) {
      _profiles.pop();
    }

    return _profiles;
  }, [
    isCompanyNotInEuCountries,
    isLoadingCompanyProfiles,
    companyProfiles,
    isLoadingBrandProfiles,
    brandProfiles,
    isLoadingResponsibleProfiles,
    responsibleProfiles,
  ]);

  const onSelect = (name: string) => {
    if (name === "companyProfileStudiesId") {
      companyCrud.setDialogs((prev) => ({
        ...prev,
        main: true,
      }));
    }
    if (name === "brandProfileStudiesId") {
      brandCrud.setDialogs((prev) => ({
        ...prev,
        main: true,
      }));
    }
    if (name === "responsibleProfileStudiesId") {
      responsibleCrud.setDialogs((prev) => ({
        ...prev,
        main: true,
      }));
    }
  };

  const onSubmit = async (data: ProfilesSchemaValues) => {
    if (!isCompanyNotInEuCountries && !data.responsibleProfileStudiesId) {
      form.setError("responsibleProfileStudiesId", {
        type: "manual",
        message:
          "El perfil de responsable es obligatorio si la empresa no está en la UE.",
      });
      return;
    }
    if ((await form.trigger()) && study.status === "step3") {
      await updateStudy({
        id: study!.id,
        companyProfileStudiesId: data.companyProfileStudiesId,
        brandProfileStudiesId: data.brandProfileStudiesId,
        responsibleProfileStudiesId: data.responsibleProfileStudiesId,
        status: "step4",
      }).unwrap();
    }

    navigate(getStepRoute({ ...study, status: "step4" }));
  };

  return {
    form,
    profiles,
    companyCrud,
    brandCrud,
    responsibleCrud,
    isLoadingCompanyProfiles,
    isLoadingBrandProfiles,
    isLoadingResponsibleProfiles,
    isCompanyInEUCountries: isCompanyNotInEuCountries,
    onSubmit,
    onSelect,
    onChangeCompany,
  };
};

export default useStepProfile;
