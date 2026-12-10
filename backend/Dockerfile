FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY CarbonOS.Api/CarbonOS.Api.csproj CarbonOS.Api/
RUN dotnet restore CarbonOS.Api/CarbonOS.Api.csproj

COPY CarbonOS.Api/ CarbonOS.Api/
RUN dotnet publish CarbonOS.Api/CarbonOS.Api.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app
COPY --from=build /app/publish .

ENV ASPNETCORE_URLS=http://+:8080
EXPOSE 8080

ENTRYPOINT ["dotnet", "CarbonOS.Api.dll"]
