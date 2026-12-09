FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY CarbonOS.slnx NuGet.Config ./
COPY backend/CarbonOS.Api/CarbonOS.Api.csproj backend/CarbonOS.Api/
RUN dotnet restore backend/CarbonOS.Api/CarbonOS.Api.csproj

COPY backend/CarbonOS.Api/ backend/CarbonOS.Api/
RUN dotnet publish backend/CarbonOS.Api/CarbonOS.Api.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app
COPY --from=build /app/publish .

ENV ASPNETCORE_URLS=http://+:8080
EXPOSE 8080

ENTRYPOINT ["dotnet", "CarbonOS.Api.dll"]
