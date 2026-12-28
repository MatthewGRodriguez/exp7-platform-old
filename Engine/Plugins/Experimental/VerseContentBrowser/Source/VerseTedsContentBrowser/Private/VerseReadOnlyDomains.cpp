// Copyright Epic Games, Inc. All Rights Reserved.
// Use of this file is governed by the Unreal Engine End User License Agreement in LICENSE.txt (https://www.unrealengine.com/eula), unless a custom license from Epic governs your use.

#include "VerseReadOnlyDomains.h"

#include "VerseAssetUtils.h"

#include "ContentSources/Columns/ContentSourcesColumns.h"
#include "Elements/Interfaces/TypedElementDataStorageInterface.h"
#include "TedsVersePathRegistry.h"

#if WITH_VERSE_COMPILER
#include "Interfaces/IPluginManager.h"
#include "ISolarisModule.h"
#include "Misc/Paths.h"
#include "VerseProjectTypes.h"
#include "VerseVM/VVMPackageTypes.h"
#endif

namespace VerseContentBrowser
{
	TArray<FVersePackagePath> FindVersePackagePaths()
	{
		TArray<FVersePackagePath> Packages;
#if WITH_VERSE_COMPILER
		if (!ISolarisModule::IsAvailable())
		{
			return Packages;
		}
		FVerseProjectContainer Project;
		ISolarisModule::Get().GetVersePackages(Project, [](FVersePackageContainer& Package)
		{
			return !Package.Settings.VersePath.IsEmpty();
		});
		for (const FVersePackageContainer& Package : Project.Packages)
		{
			const EVersePackageScope Scope = Package.Settings.VerseScope;
			const bool bIsAPI = Scope == EVersePackageScope::PublicAPI || Scope == EVersePackageScope::InternalAPI;
			Packages.Add({
				.VersePath = Package.Settings.VersePath,
				.bIsReadOnly = Package.Settings.VerseRole != EVersePackageRole::Source || bIsAPI,
				.DirPath = Package.DirPath });
		}
#endif
		return Packages;
	}

	TArray<FVersePackagePath> FindVersePluginPaths()
	{
		TArray<FVersePackagePath> Plugins;
#if WITH_VERSE_COMPILER
		for (const TSharedRef<IPlugin>& Plugin : IPluginManager::Get().GetEnabledPluginsWithContent())
		{
			if (!Plugin->GetVersePath().IsEmpty() && Plugin->IsMounted())
			{
				const EVerseScope::Type Scope = Plugin->GetDescriptor().VerseScope;
				Plugins.Add({
					.VersePath = Plugin->GetVersePath(),
					.bIsReadOnly = Scope == EVerseScope::PublicAPI || Scope == EVerseScope::InternalAPI,
					.DirPath = FPaths::ConvertRelativePathToFull(Plugin->GetContentDir()) });
			}
		}
#endif
		return Plugins;
	}

	bool IsReadOnlyVerseDomain(FStringView VersePath, TConstArrayView<FVersePackagePath> Packages)
	{
		auto IsAtOrBelow = [](FStringView Path, FStringView Prefix)
		{
			Prefix.TrimEndInline();
			if (Prefix.EndsWith(TEXT('/')))
			{
				Prefix.LeftChopInline(1);
			}
			return Path.StartsWith(Prefix, ESearchCase::IgnoreCase) && (Path.Len() == Prefix.Len() || Path[Prefix.Len()] == TEXT('/'));
		};
		bool bHasPackage = false;
		for (const FVersePackagePath& Package : Packages)
		{
			if (IsAtOrBelow(Package.VersePath, VersePath) || IsAtOrBelow(VersePath, Package.VersePath))
			{
				if (!Package.bIsReadOnly)
				{
					return false;
				}
				bHasPackage = true;
			}
		}
		return bHasPackage;
	}

	void UpdateReadOnlyDomains(UE::Editor::DataStorage::ICoreProvider& Storage, TConstArrayView<FVersePackagePath> Packages,
		TConstArrayView<FVersePackagePath> Plugins, TConstArrayView<UE::Editor::DataStorage::RowHandle> ExtraDomainRows,
		TSet<UE::Editor::DataStorage::RowHandle>& InOutTaggedRows)
	{
		using namespace UE::Editor::DataStorage;

		const RowHandle RootRow = GetVersePathRootRow(Storage).GetValueOr(FTedsRowHandle{});
		if ((Packages.IsEmpty() && Plugins.IsEmpty()) || !Storage.IsRowAvailable(RootRow))
		{
			ClearReadOnlyDomains(Storage, InOutTaggedRows);
			return;
		}

		TSet<RowHandle> ReadOnlyRows;
		const TArray<RowHandle> DomainRows = GetVersePathChildRows(Storage, RootRow).GetValueOr(TArray<RowHandle>());
		// A domain of the registry has packages, which tell its state. A plugin of Epic with no Verse code and no API scope, such as one
		// at /Fortnite.com/Season44_BRLobby, is editable, so it would make such a domain editable
		for (const RowHandle Row : DomainRows)
		{
			const FString VersePath = GetVersePathStringForRow(Storage, Row).GetValueOr(FString());
			if (!VersePath.IsEmpty() && IsReadOnlyVerseDomain(VersePath, Packages))
			{
				ReadOnlyRows.Add(Row);
			}
		}
		for (const RowHandle Row : ExtraDomainRows)
		{
			const FString VersePath = GetItemVersePath(Storage, Row);
			if (!VersePath.IsEmpty() && IsReadOnlyVerseDomain(VersePath, Plugins))
			{
				ReadOnlyRows.Add(Row);
			}
		}
		// The tag of a domain which is not in DomainRows or ExtraDomainRows stays, as the virtual modules of the extra items of a test
		// are not the ones of the open views
		for (TSet<RowHandle>::TIterator It = InOutTaggedRows.CreateIterator(); It; ++It)
		{
			if (!Storage.IsRowAvailable(*It))
			{
				It.RemoveCurrent();
			}
			else if (!ReadOnlyRows.Contains(*It) && (DomainRows.Contains(*It) || ExtraDomainRows.Contains(*It)))
			{
				Storage.RemoveColumn<FReadOnlyNavigableRowTag>(*It);
				It.RemoveCurrent();
			}
		}
		for (const RowHandle Row : ReadOnlyRows)
		{
			if (!InOutTaggedRows.Contains(Row) && !Storage.HasColumns<FReadOnlyNavigableRowTag>(Row))
			{
				Storage.AddColumn<FReadOnlyNavigableRowTag>(Row);
				InOutTaggedRows.Add(Row);
			}
		}
	}

	void ClearReadOnlyDomains(UE::Editor::DataStorage::ICoreProvider& Storage, TSet<UE::Editor::DataStorage::RowHandle>& InOutTaggedRows)
	{
		for (const UE::Editor::DataStorage::RowHandle Row : InOutTaggedRows)
		{
			if (Storage.IsRowAvailable(Row))
			{
				Storage.RemoveColumn<FReadOnlyNavigableRowTag>(Row);
			}
		}
		InOutTaggedRows.Reset();
	}
}
